import type { Api } from './api.js'
import type { Ruleset, RulesetBody } from './rules.js'
import type { RepoSettings, Standard } from './settings.js'

import { cleanBranches } from './branches.js'
import { actionsPatch, securityDrift } from './hardening.js'
import {
    buildRuleset,
    buildTagRuleset,
    matches,
    missingChecks,
} from './rules.js'
import { metadataViolations, settingsPatch } from './settings.js'

export interface Options extends Standard {
    apply: boolean
    deleteMergedBranches: boolean
    name: string
    releaseApp: string
    removeRulesets: string[]
    repos: string[]
    requiredChecks: string[]
    requirePullRequest: boolean
    skipRepos: string[]
    strictChecks: boolean
}

export interface Result {
    action: 'error' | Sync
    applied?: string[]
    branches: string[]
    checks: string[]
    error?: string
    missing: string[]
    private: boolean
    removed: string[]
    repo: string
    settings: string[]
    tags?: Sync
    unavailable: string[]
    unmerged: string[]
    violations: string[]
}

type Sync = 'create' | 'unchanged' | 'update'

export async function protect(
    api: Api,
    repo: string,
    isPrivate: boolean,
    options: Options,
    defaultBranch: string,
    releaseAppId?: number
): Promise<Result> {
    const existing = await api.rulesets(repo)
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
        removed: [],
        repo,
        settings: [],
        unavailable: [],
        unmerged: [],
        violations: [],
    }

    const action = await sync(
        api,
        repo,
        existing,
        buildRuleset({
            checks: missing.length > 0 ? [] : checks,
            name: options.name,
            requirePullRequest: options.requirePullRequest,
            strictChecks: options.strictChecks,
        }),
        options.apply
    )

    if (releaseAppId === undefined) {
        return {
            ...base,
            action,
            removed: await retire(api, repo, existing, options, false),
        }
    }

    try {
        const tags = await sync(
            api,
            repo,
            existing,
            buildTagRuleset({
                appId: releaseAppId,
                name: `${options.name}-tags`,
            }),
            options.apply
        )

        return {
            ...base,
            action,
            removed: await retire(api, repo, existing, options, true),
            tags,
        }
    } catch (error) {
        if (statusOf(error) !== 422) {
            throw error
        }

        return {
            ...base,
            action,
            removed: await retire(api, repo, existing, options, false),
            unavailable: ['tag ruleset'],
        }
    }
}

export async function run(api: Api, options: Options): Promise<Result[]> {
    const skipped = new Set(options.skipRepos.map(name => name.toLowerCase()))
    const listed =
        options.repos.length > 0
            ? await api.visibility(options.repos)
            : await api.ownRepos()
    const repos = listed.filter(({ name }) => !skipped.has(name.toLowerCase()))
    const releaseAppId = options.releaseApp
        ? await api.appId(options.releaseApp)
        : undefined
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
                current.default_branch,
                releaseAppId
            )

            if (options.apply) {
                if (protectedRepo.action !== 'unchanged') {
                    applied.push('ruleset')
                }

                if (protectedRepo.tags && protectedRepo.tags !== 'unchanged') {
                    applied.push('tag ruleset')
                }

                if (protectedRepo.removed.length > 0) {
                    applied.push('removed rulesets')
                }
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
                removed: [],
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
        unavailable: [...result.unavailable, ...security.unavailable],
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
    if (!options.actionsHardening) {
        return []
    }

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
    if (!options.securityFeatures) {
        return { changed: [], unavailable: [] }
    }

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
    if (required.length === 0) {
        return new Set()
    }

    const shas = [
        ...(await api.branchHeads(repo, defaultBranch)),
        ...(await api.latestPullHeads(repo)),
    ]
    const names = await Promise.all(shas.map(sha => api.checkRuns(repo, sha)))

    return new Set(names.flat())
}

async function retire(
    api: Api,
    repo: string,
    existing: Ruleset[],
    options: Options,
    tagsInPlace: boolean
): Promise<string[]> {
    const managed = new Set([`${options.name}-tags`, options.name])
    const retired = existing.filter(
        rule =>
            options.removeRulesets.includes(rule.name) &&
            !managed.has(rule.name) &&
            (tagsInPlace || rule.target !== 'tag')
    )

    if (options.apply) {
        for (const rule of retired) {
            await api.deleteRuleset(repo, rule.id)
        }
    }

    return retired.map(rule => rule.name)
}

function statusOf(error: unknown): unknown {
    return typeof error === 'object' && error !== null && 'status' in error
        ? error.status
        : undefined
}

async function sync(
    api: Api,
    repo: string,
    existing: Ruleset[],
    body: RulesetBody,
    apply: boolean
): Promise<Sync> {
    const found = existing.find(rule => rule.name === body.name)

    if (found && matches(await api.ruleset(repo, found.id), body)) {
        return 'unchanged'
    }

    if (apply) {
        await api.write(repo, body, found?.id)
    }

    return found ? 'update' : 'create'
}
