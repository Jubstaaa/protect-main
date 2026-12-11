import type { Options } from './protect.js'

import { parseMergeMethods } from './settings.js'

export interface RawOptions {
    actionsHardening: boolean
    allowAutoMerge: boolean
    allowUpdateBranch: boolean
    apply: boolean
    deleteBranchOnMerge: boolean
    deleteMergedBranches: boolean
    disableDiscussions: boolean
    disableProjects: boolean
    disableWiki: boolean
    mergeMethods: string
    minTopics: string
    name: string
    releaseApp: string
    repos: string
    requiredChecks: string
    requireMetadata: boolean
    requirePullRequest: boolean
    securityFeatures: boolean
    skipRepos: string
    strictChecks: boolean
}

const DEFAULT_NAME = 'protect-main'
const DEFAULT_MIN_TOPICS = '3'

export function resolveOptions(raw: RawOptions): Options {
    return {
        actionsHardening: raw.actionsHardening,
        allowAutoMerge: raw.allowAutoMerge,
        allowUpdateBranch: raw.allowUpdateBranch,
        apply: raw.apply,
        deleteBranchOnMerge: raw.deleteBranchOnMerge,
        deleteMergedBranches: raw.deleteMergedBranches,
        disableDiscussions: raw.disableDiscussions,
        disableProjects: raw.disableProjects,
        disableWiki: raw.disableWiki,
        mergeMethods: parseMergeMethods(raw.mergeMethods),
        minTopics: wholeNumber('min-topics', raw.minTopics, DEFAULT_MIN_TOPICS),
        name: raw.name || DEFAULT_NAME,
        releaseApp: raw.releaseApp.trim(),
        repos: names(raw.repos),
        requiredChecks: raw.requiredChecks
            .split(',')
            .map(name => name.trim())
            .filter(Boolean),
        requireMetadata: raw.requireMetadata,
        requirePullRequest: raw.requirePullRequest,
        securityFeatures: raw.securityFeatures,
        skipRepos: names(raw.skipRepos),
        strictChecks: raw.strictChecks,
    }
}

function names(raw: string): string[] {
    return raw.split(/[\s,]+/).filter(Boolean)
}

function wholeNumber(label: string, raw: string, fallback: string): number {
    const value = Number(raw || fallback)
    if (!Number.isInteger(value) || value < 0) {
        throw new Error(`${label} must be a whole number, got "${raw}"`)
    }
    return value
}
