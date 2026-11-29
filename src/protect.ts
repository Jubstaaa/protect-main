import type { Api } from './api.js'
import type { RepoSettings, Standard } from './settings.js'

import { cleanBranches } from './branches.js'
import { actionsPatch, securityDrift } from './hardening.js'
import { buildRuleset, missingChecks } from './rules.js'
import { metadataViolations, settingsPatch } from './settings.js'

export interface Options extends Standard {
    apply: boolean
    deleteMergedBranches: boolean
    name: string
    repos: string[]
    requiredChecks: string[]
    requirePullRequest: boolean
    skipRepos: string[]
    strictChecks: boolean
}

export interface Result {
    action: 'create' | 'error' | 'skip' | 'update'
    applied?: string[]
    branches: string[]
    checks: string[]
    error?: string
    missing: string[]
    private: boolean
    repo: string
    settings: string[]
    unavailable: string[]
    unmerged: string[]
    violations: string[]
}

export async function protect(
    api: Api,
    repo: string,
    isPrivate: boolean,
    options: Options,
    defaultBranch: string
): Promise<Result> {
    const found = (await api.rulesets(repo)).find(
        rule => rule.name === options.name
    )
    const checks = options.requiredChecks
    const missing = missingChecks(
        checks,
        await reportedChecks(api, repo, defaultBranch, checks)
    )
    const base = {
        branches: [],
        checks,
        missing,
        private: isPrivate,
        repo,
        settings: [],
        unavailable: [],
        unmerged: [],
        violations: [],
    }

    if (missing.length > 0) return { ...base, action: 'skip' }

    if (options.apply) {
        await api.write(
            repo,
            buildRuleset({
                checks,
                name: options.name,
                requirePullRequest: options.requirePullRequest,
                strictChecks: options.strictChecks,
            }),
            found?.id
        )
    }

    return { ...base, action: found ? 'update' : 'create' }
}

export async function run(api: Api, options: Options): Promise<Result[]> {
    const skipped = new Set(options.skipRepos.map(name => name.toLowerCase()))
    const listed =
        options.repos.length > 0
            ? await api.visibility(options.repos)
            : await api.ownRepos()
    const repos = listed.filter(({ name }) => !skipped.has(name.toLowerCase()))
    const results: Result[] = []

    for (const { name, private: isPrivate } of repos) {
        const applied: string[] = []
        try {
            const current = await api.settings(name)
            const protectedRepo = await protect(
                api,
                name,
                isPrivate,
                options,
                current.default_branch
            )
            if (options.apply && protectedRepo.action !== 'skip') {
                applied.push('ruleset')
            }
            results.push(
                await enforce(api, protectedRepo, current, options, applied)
            )
        } catch (error) {
            results.push({
                action: 'error',
                applied,
                branches: [],
                checks: [],
                error: error instanceof Error ? error.message : String(error),
                missing: [],
                private: isPrivate,
                repo: name,
                settings: [],
                unavailable: [],
                unmerged: [],
                violations: [],
            })
        }
    }

    return results
}

async function enforce(
    api: Api,
    result: Result,
    current: RepoSettings,
    options: Options,
    applied: string[]
): Promise<Result> {
    const patch = settingsPatch(current, options)
    const changed: string[] = Object.keys(patch)

    if (options.apply && changed.length > 0) {
        await api.updateSettings(result.repo, patch)
        applied.push(...changed)
    }

    const security = await enforceSecurity(api, result.repo, current, options)
    applied.push(...security.changed)
    const actions = await enforceActions(api, result.repo, options)
    applied.push(...actions)
    changed.push(...security.changed, ...actions)

    const cleanup = options.deleteMergedBranches
        ? await cleanBranches(
              api,
              result.repo,
              current.default_branch,
              options.apply
          )
        : { removed: [], unmerged: [] }

    return {
        ...result,
        branches: cleanup.removed,
        settings: changed,
        unavailable: security.unavailable,
        unmerged: cleanup.unmerged,
        violations: options.requireMetadata
            ? metadataViolations(current, options.minTopics)
            : [],
    }
}

async function enforceActions(
    api: Api,
    repo: string,
    options: Options
): Promise<string[]> {
    if (!options.actionsHardening) return []
    const current = await api.actions(repo)
    const patch = actionsPatch(current)
    const changed = Object.keys(patch)

    if (options.apply && changed.length > 0) {
        await api.updateActions(repo, patch, current)
    }

    return changed
}

async function enforceSecurity(
    api: Api,
    repo: string,
    current: RepoSettings,
    options: Options
): Promise<{ changed: string[]; unavailable: string[] }> {
    if (!options.securityFeatures) return { changed: [], unavailable: [] }
    const drift = securityDrift(current, await api.vulnerabilityAlerts(repo))
    const unavailable = options.apply
        ? await api.enableSecurity(repo, drift)
        : []

    return {
        changed: drift.filter(feature => !unavailable.includes(feature)),
        unavailable,
    }
}

async function reportedChecks(
    api: Api,
    repo: string,
    defaultBranch: string,
    required: string[]
): Promise<Set<string>> {
    if (required.length === 0) return new Set()
    const shas = [
        ...(await api.branchHeads(repo, defaultBranch)),
        ...(await api.latestPullHeads(repo)),
    ]
    const names = await Promise.all(shas.map(sha => api.checkRuns(repo, sha)))

    return new Set(names.flat())
}
