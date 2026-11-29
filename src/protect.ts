import type { Api } from './api.js'
import type { Standard } from './settings.js'

import { cleanBranches } from './branches.js'
import {
    buildRuleset,
    existingChecks,
    intersect,
    reportedChecks,
} from './rules.js'
import { metadataViolations, settingsPatch } from './settings.js'

export interface Options extends Standard {
    apply: boolean
    deleteMergedBranches: boolean
    name: string
    repos: string[]
    requirePullRequest: boolean
    samplePulls: number
}

export interface Result {
    action: 'create' | 'update'
    branches: string[]
    checks: string[]
    error?: string
    private: boolean
    repo: string
    settings: string[]
    unmerged: string[]
    violations: string[]
}

export async function discoverChecks(
    api: Api,
    repo: string,
    samplePulls: number
): Promise<string[]> {
    const heads = await api.mergedPullHeads(repo)
    const samples: Set<string>[] = []

    for (const sha of heads) {
        if (samples.length === samplePulls) break
        const names = reportedChecks(await api.jobs(repo, sha))
        if (names.size > 0) samples.push(names)
    }

    return intersect(samples)
}

export async function protect(
    api: Api,
    repo: string,
    isPrivate: boolean,
    options: Options
): Promise<Result> {
    const found = (await api.rulesets(repo)).find(
        rule => rule.name === options.name
    )
    const discovered = await discoverChecks(api, repo, options.samplePulls)
    const kept = found ? existingChecks(await api.ruleset(repo, found.id)) : []
    const checks = discovered.length > 0 ? discovered : kept

    if (options.apply) {
        await api.write(
            repo,
            buildRuleset({
                checks,
                name: options.name,
                requirePullRequest: options.requirePullRequest,
            }),
            found?.id
        )
    }

    return {
        action: found ? 'update' : 'create',
        branches: [],
        checks,
        private: isPrivate,
        repo,
        settings: [],
        unmerged: [],
        violations: [],
    }
}

export async function run(api: Api, options: Options): Promise<Result[]> {
    const repos =
        options.repos.length > 0
            ? await api.visibility(options.repos)
            : await api.ownRepos()
    const results: Result[] = []

    for (const { name, private: isPrivate } of repos) {
        try {
            const protectedRepo = await protect(api, name, isPrivate, options)
            results.push(await enforce(api, protectedRepo, options))
        } catch (error) {
            results.push({
                action: 'update',
                branches: [],
                checks: [],
                error: error instanceof Error ? error.message : String(error),
                private: isPrivate,
                repo: name,
                settings: [],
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
    options: Options
): Promise<Result> {
    const current = await api.settings(result.repo)
    const patch = settingsPatch(current, options)
    const changed = Object.keys(patch)

    if (options.apply && changed.length > 0) {
        await api.updateSettings(result.repo, patch)
    }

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
        unmerged: cleanup.unmerged,
        violations: options.requireMetadata
            ? metadataViolations(current, options.minTopics)
            : [],
    }
}
