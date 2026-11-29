import * as core from '@actions/core'

import type { Options } from './protect.js'

import { parseMergeMethods } from './settings.js'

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
    const samplePulls = Number(core.getInput('sample-pulls') || '3')
    if (!Number.isInteger(samplePulls) || samplePulls < 1) {
        throw new Error(
            `sample-pulls must be a positive whole number, got "${core.getInput('sample-pulls')}"`
        )
    }

    const minTopics = Number(core.getInput('min-topics') || '3')
    if (!Number.isInteger(minTopics) || minTopics < 0) {
        throw new Error(
            `min-topics must be a whole number, got "${core.getInput('min-topics')}"`
        )
    }

    return {
        apply: core.getBooleanInput('apply'),
        deleteBranchOnMerge: core.getBooleanInput('delete-branch-on-merge'),
        deleteMergedBranches: core.getBooleanInput('delete-merged-branches'),
        failOnMetadata: core.getBooleanInput('fail-on-metadata'),
        mergeMethods: parseMergeMethods(core.getInput('merge-methods')),
        minTopics,
        name: core.getInput('ruleset-name') || 'protect-main',
        owner,
        repos: core
            .getInput('repos')
            .split(/[\s,]+/)
            .filter(Boolean),
        requireMetadata: core.getBooleanInput('require-metadata'),
        requirePullRequest: core.getBooleanInput('require-pull-request'),
        samplePulls,
        token,
    }
}
