import { describe, expect, it } from 'vitest'

import type { RawOptions } from '../src/options.js'

import { resolveOptions } from '../src/options.js'

const raw = (overrides: Partial<RawOptions> = {}): RawOptions => ({
    actionsHardening: true,
    allowAutoMerge: true,
    allowUpdateBranch: true,
    apply: false,
    deleteBranchOnMerge: true,
    deleteMergedBranches: false,
    disableDiscussions: true,
    disableProjects: true,
    disableWiki: true,
    mergeMethods: '',
    minTopics: '',
    name: '',
    releaseApp: '',
    removeRulesets: '',
    repos: '',
    requiredChecks: 'check',
    requireMetadata: true,
    requirePullRequest: true,
    securityFeatures: true,
    skipRepos: '',
    strictChecks: false,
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
            requiredChecks: ['check'],
            skipRepos: [],
            strictChecks: false,
        })
    })

    it('passes the feature, security and Actions switches through', () => {
        expect(
            resolveOptions(
                raw({
                    actionsHardening: false,
                    allowAutoMerge: false,
                    disableWiki: false,
                    securityFeatures: false,
                })
            )
        ).toMatchObject({
            actionsHardening: false,
            allowAutoMerge: false,
            allowUpdateBranch: true,
            disableDiscussions: true,
            disableProjects: true,
            disableWiki: false,
            securityFeatures: false,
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

    it('accepts zero topics but not a negative number', () => {
        expect(resolveOptions(raw({ minTopics: '0' })).minTopics).toBe(0)
        expect(() => resolveOptions(raw({ minTopics: '-1' }))).toThrow(
            'min-topics must be a whole number, got "-1"'
        )
    })

    it('splits required checks on commas only, keeping spaces inside a name', () => {
        expect(
            resolveOptions(raw({ requiredChecks: 'check / gate, image ,' }))
                .requiredChecks
        ).toEqual(['check / gate', 'image'])
    })

    it('allows an empty list of required checks', () => {
        expect(
            resolveOptions(raw({ requiredChecks: '' })).requiredChecks
        ).toEqual([])
    })

    it('splits skip-repos on whitespace and commas', () => {
        expect(resolveOptions(raw({ skipRepos: 'a, b\nc' })).skipRepos).toEqual(
            ['a', 'b', 'c']
        )
    })

    it('rejects non-numeric and fractional numbers instead of passing NaN on', () => {
        expect(() => resolveOptions(raw({ minTopics: 'abc' }))).toThrow(
            'min-topics must be a whole number, got "abc"'
        )
        expect(() => resolveOptions(raw({ minTopics: '1.5' }))).toThrow(
            'min-topics'
        )
    })

    it('rejects unknown merge methods', () => {
        expect(() => resolveOptions(raw({ mergeMethods: 'ff' }))).toThrow(
            'merge-methods'
        )
    })

    it('remove-rulesets splits on commas only, so a name may hold spaces', () => {
        expect(
            resolveOptions(
                raw({ removeRulesets: 'protect-release-tags, protect main ,' })
            ).removeRulesets
        ).toEqual(['protect-release-tags', 'protect main'])
    })
})
