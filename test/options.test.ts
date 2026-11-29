import { describe, expect, it } from 'vitest'

import type { RawOptions } from '../src/options.js'

import { resolveOptions } from '../src/options.js'

const raw = (overrides: Partial<RawOptions> = {}): RawOptions => ({
    apply: false,
    deleteBranchOnMerge: true,
    deleteMergedBranches: false,
    mergeMethods: '',
    minTopics: '',
    name: '',
    repos: '',
    requireMetadata: true,
    requirePullRequest: true,
    samplePulls: '',
    ...overrides,
})

describe('resolveOptions', () => {
    it('fills the documented defaults from empty strings', () => {
        const options = resolveOptions(raw())
        expect(options).toMatchObject({
            mergeMethods: ['squash'],
            minTopics: 3,
            name: 'protect-main',
            repos: [],
            samplePulls: 3,
        })
    })

    it('splits repos on whitespace and commas', () => {
        expect(resolveOptions(raw({ repos: 'a, b\nc  d' })).repos).toEqual([
            'a',
            'b',
            'c',
            'd',
        ])
    })

    it('accepts zero topics but not zero sampled pulls', () => {
        expect(resolveOptions(raw({ minTopics: '0' })).minTopics).toBe(0)
        expect(() => resolveOptions(raw({ samplePulls: '0' }))).toThrow(
            'sample-pulls must be a positive whole number, got "0"'
        )
    })

    it('rejects non-numeric and fractional numbers instead of passing NaN on', () => {
        expect(() => resolveOptions(raw({ minTopics: 'abc' }))).toThrow(
            'min-topics must be a whole number, got "abc"'
        )
        expect(() => resolveOptions(raw({ samplePulls: '1.5' }))).toThrow(
            'sample-pulls'
        )
    })

    it('rejects unknown merge methods', () => {
        expect(() => resolveOptions(raw({ mergeMethods: 'ff' }))).toThrow(
            'merge-methods'
        )
    })
})
