import type { Options } from './protect.js'

import { parseMergeMethods } from './settings.js'

export interface RawOptions {
    apply: boolean
    deleteBranchOnMerge: boolean
    deleteMergedBranches: boolean
    mergeMethods: string
    minTopics: string
    name: string
    repos: string
    requireMetadata: boolean
    requirePullRequest: boolean
    samplePulls: string
}

const DEFAULT_NAME = 'protect-main'
const DEFAULT_MIN_TOPICS = '3'
const DEFAULT_SAMPLE_PULLS = '3'

export function resolveOptions(raw: RawOptions): Options {
    return {
        apply: raw.apply,
        deleteBranchOnMerge: raw.deleteBranchOnMerge,
        deleteMergedBranches: raw.deleteMergedBranches,
        mergeMethods: parseMergeMethods(raw.mergeMethods),
        minTopics: wholeNumber(
            'min-topics',
            raw.minTopics,
            DEFAULT_MIN_TOPICS,
            0
        ),
        name: raw.name || DEFAULT_NAME,
        repos: raw.repos.split(/[\s,]+/).filter(Boolean),
        requireMetadata: raw.requireMetadata,
        requirePullRequest: raw.requirePullRequest,
        samplePulls: wholeNumber(
            'sample-pulls',
            raw.samplePulls,
            DEFAULT_SAMPLE_PULLS,
            1
        ),
    }
}

function wholeNumber(
    label: string,
    raw: string,
    fallback: string,
    minimum: number
): number {
    const value = Number(raw || fallback)
    if (!Number.isInteger(value) || value < minimum) {
        const kind = minimum > 0 ? 'a positive whole number' : 'a whole number'
        throw new Error(`${label} must be ${kind}, got "${raw}"`)
    }
    return value
}
