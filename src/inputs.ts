import * as core from '@actions/core'

import type { Options } from './protect.js'

import { resolveOptions } from './options.js'

export interface Inputs extends Options {
    failOnMetadata: boolean
    owner: string
    token: string
}

export function readInputs(): Inputs {
    const token = core.getInput('token', { required: true })
    const owner =
        core.getInput('owner') || (process.env.GITHUB_REPOSITORY_OWNER ?? '')

    if (!owner) {
        throw new Error(
            'owner is required when the action runs outside a repository'
        )
    }

    return {
        ...resolveOptions({
            actionsHardening: core.getBooleanInput('actions-hardening'),
            allowAutoMerge: core.getBooleanInput('allow-auto-merge'),
            allowUpdateBranch: core.getBooleanInput('allow-update-branch'),
            apply: core.getBooleanInput('apply'),
            deleteBranchOnMerge: core.getBooleanInput('delete-branch-on-merge'),
            deleteMergedBranches: core.getBooleanInput(
                'delete-merged-branches'
            ),
            disableDiscussions: core.getBooleanInput('disable-discussions'),
            disableProjects: core.getBooleanInput('disable-projects'),
            disableWiki: core.getBooleanInput('disable-wiki'),
            mergeMethods: core.getInput('merge-methods'),
            minTopics: core.getInput('min-topics'),
            name: core.getInput('ruleset-name'),
            releaseApp: core.getInput('release-app'),
            removeRulesets: core.getInput('remove-rulesets'),
            repos: core.getInput('repos'),
            requiredChecks: core.getInput('required-checks'),
            requireMetadata: core.getBooleanInput('require-metadata'),
            requirePullRequest: core.getBooleanInput('require-pull-request'),
            securityFeatures: core.getBooleanInput('security-features'),
            skipRepos: core.getInput('skip-repos'),
            strictChecks: core.getBooleanInput('strict-checks'),
        }),
        failOnMetadata: core.getBooleanInput('fail-on-metadata'),
        owner,
        token,
    }
}
