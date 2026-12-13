import { describe, expect, test } from 'vitest'

import type { Branch, BranchPull } from '../src/api.js'
import type { Options } from '../src/protect.js'

import { run } from '../src/protect.js'
import { metadataViolations, parseMergeMethods } from '../src/settings.js'
import { compliant, fakeApi } from './fake-api.js'

const options: Options = {
    actionsHardening: true,
    allowAutoMerge: true,
    allowUpdateBranch: true,
    apply: true,
    deleteBranchOnMerge: true,
    deleteMergedBranches: false,
    disableDiscussions: true,
    disableProjects: true,
    disableWiki: true,
    mergeMethods: ['squash'],
    minTopics: 3,
    name: 'protect-main',
    releaseApp: '',
    removeRulesets: [],
    repos: [],
    requiredChecks: [],
    requireMetadata: true,
    requirePullRequest: true,
    securityFeatures: true,
    skipRepos: [],
    strictChecks: false,
}

function branch(name: string, sha = name, isProtected = false): Branch {
    return { name, protected: isProtected, sha }
}

function pull(headSha: string, open = false): BranchPull {
    return { headSha, open }
}

describe('repository settings', () => {
    test('a compliant repository writes no settings', async () => {
        const { api, updated } = fakeApi({ repos: ['app'] })
        const [result] = await run(api, options)

        expect(result?.settings).toEqual([])
        expect(result?.violations).toEqual([])
        expect(updated).toHaveLength(0)
    })

    test('turns on delete branch on merge', async () => {
        const { api, updated } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })
        const [result] = await run(api, options)

        expect(result?.settings).toEqual(['delete_branch_on_merge'])
        expect(updated).toEqual([
            { patch: { delete_branch_on_merge: true }, repo: 'app' },
        ])
    })

    test('leaves delete branch on merge alone when not asked', async () => {
        const { api, updated } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })

        await run(api, { ...options, deleteBranchOnMerge: false })
        expect(updated).toHaveLength(0)
    })

    test('allows only the named merge methods and sets squash commit text', async () => {
        const { api, updated } = fakeApi({
            repos: ['app'],
            settings: {
                app: {
                    allow_merge_commit: true,
                    allow_rebase_merge: true,
                    allow_squash_merge: false,
                    squash_merge_commit_message: 'COMMIT_MESSAGES',
                    squash_merge_commit_title: 'COMMIT_OR_PR_TITLE',
                },
            },
        })

        await run(api, options)
        expect(updated[0]?.patch).toEqual({
            allow_merge_commit: false,
            allow_rebase_merge: false,
            allow_squash_merge: true,
            squash_merge_commit_message: 'PR_BODY',
            squash_merge_commit_title: 'PR_TITLE',
        })
    })

    test('without squash the commit text is not touched', async () => {
        const { api, updated } = fakeApi({
            repos: ['app'],
            settings: {
                app: { squash_merge_commit_title: 'COMMIT_OR_PR_TITLE' },
            },
        })

        await run(api, { ...options, mergeMethods: ['merge', 'rebase'] })
        expect(updated[0]?.patch).toEqual({
            allow_merge_commit: true,
            allow_rebase_merge: true,
            allow_squash_merge: false,
        })
    })

    test('a dry run reports the changes and writes nothing', async () => {
        const { api, updated, written } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })
        const [result] = await run(api, { ...options, apply: false })

        expect(result?.settings).toEqual(['delete_branch_on_merge'])
        expect(updated).toHaveLength(0)
        expect(written).toHaveLength(0)
    })
})

describe('parseMergeMethods', () => {
    test('defaults to squash', () => {
        expect(parseMergeMethods('')).toEqual(['squash'])
    })

    test('accepts a comma list in any order', () => {
        expect(parseMergeMethods('rebase, squash')).toEqual([
            'squash',
            'rebase',
        ])
    })

    test('rejects an unknown method', () => {
        expect(() => parseMergeMethods('squash,fast-forward')).toThrow(
            'fast-forward'
        )
    })
})

describe('metadata', () => {
    test('a compliant repository has no violations', () => {
        expect(metadataViolations(compliant, 3)).toEqual([])
    })

    test('an empty description', () => {
        expect(
            metadataViolations({ ...compliant, description: '' }, 3)
        ).toEqual(['description is empty'])
    })

    test('a description without a final period', () => {
        expect(
            metadataViolations({ ...compliant, description: 'No period' }, 3)
        ).toEqual(['description does not end with a period'])
    })

    test('a description over 120 characters', () => {
        const description = `${'a'.repeat(120)}.`

        expect(metadataViolations({ ...compliant, description }, 3)).toEqual([
            'description is 121 characters, over 120',
        ])
    })

    test('a description of exactly 120 characters passes', () => {
        const description = `${'a'.repeat(119)}.`

        expect(metadataViolations({ ...compliant, description }, 3)).toEqual([])
    })

    test('an emoji', () => {
        expect(
            metadataViolations(
                { ...compliant, description: 'Fast \u{1F680}.' },
                3
            )
        ).toEqual(['description contains an emoji'])
    })

    test('an em dash and an en dash', () => {
        for (const dash of ['\u2014', '\u2013']) {
            expect(
                metadataViolations(
                    { ...compliant, description: `One ${dash} two.` },
                    3
                )
            ).toEqual(['description contains an em or en dash'])
        }
    })

    test('a hyphen is fine', () => {
        expect(
            metadataViolations({ ...compliant, description: 'One - two.' }, 3)
        ).toEqual([])
    })

    test('a missing homepage', () => {
        expect(metadataViolations({ ...compliant, homepage: ' ' }, 3)).toEqual([
            'homepage is empty',
        ])
    })

    test('too few topics', () => {
        expect(
            metadataViolations({ ...compliant, topics: ['one'] }, 3)
        ).toEqual(['1 topics, fewer than 3'])
    })

    test('min-topics is configurable', () => {
        expect(
            metadataViolations({ ...compliant, topics: ['one'] }, 1)
        ).toEqual([])
    })

    test('violations are reported and never written', async () => {
        const { api, updated, written } = fakeApi({
            repos: ['app'],
            settings: { app: { description: 'bad', homepage: '' } },
        })
        const [result] = await run(api, options)

        expect(result?.violations).toEqual([
            'description does not end with a period',
            'homepage is empty',
        ])
        expect(updated).toHaveLength(0)
        expect(written).toHaveLength(1)
    })

    test('require-metadata off skips the check', async () => {
        const { api } = fakeApi({
            repos: ['app'],
            settings: { app: { description: '', homepage: '' } },
        })
        const [result] = await run(api, { ...options, requireMetadata: false })

        expect(result?.violations).toEqual([])
    })

    test('every repository is processed even when one has violations', async () => {
        const { api } = fakeApi({
            repos: ['one', 'two'],
            settings: { one: { homepage: '' } },
        })
        const results = await run(api, options)

        expect(results.map(result => result.violations.length)).toEqual([1, 0])
    })
})

describe('stale branches', () => {
    const cleanup = { ...options, deleteMergedBranches: true }

    test('does nothing unless asked', async () => {
        const { api, deleted } = fakeApi({
            branches: { app: [branch('old')] },
            pulls: { 'app@old': [pull('old')] },
            repos: ['app'],
        })
        const [result] = await run(api, options)

        expect(result?.branches).toEqual([])
        expect(deleted).toHaveLength(0)
    })

    test('deletes a branch whose latest pull request is merged or closed', async () => {
        const { api, deleted } = fakeApi({
            branches: { app: [branch('old'), branch('main')] },
            pulls: { 'app@old': [pull('old')] },
            repos: ['app'],
        })
        const [result] = await run(api, cleanup)

        expect(result?.branches).toEqual(['old'])
        expect(deleted).toEqual(['app@old'])
    })

    test('a dry run reports the deletion and writes nothing', async () => {
        const { api, deleted } = fakeApi({
            branches: { app: [branch('old')] },
            pulls: { 'app@old': [pull('old')] },
            repos: ['app'],
        })
        const [result] = await run(api, { ...cleanup, apply: false })

        expect(result?.branches).toEqual(['old'])
        expect(deleted).toHaveLength(0)
    })

    test('never deletes the default branch or a protected branch', async () => {
        const { api, deleted } = fakeApi({
            branches: {
                app: [branch('main'), branch('release', 'release', true)],
            },
            pulls: {
                'app@main': [pull('main')],
                'app@release': [pull('release')],
            },
            repos: ['app'],
        })

        await run(api, cleanup)
        expect(deleted).toHaveLength(0)
    })

    test('never deletes a branch with an open pull request', async () => {
        const { api, deleted } = fakeApi({
            branches: { app: [branch('busy')] },
            pulls: { 'app@busy': [pull('busy', true), pull('busy')] },
            repos: ['app'],
        })
        const [result] = await run(api, cleanup)

        expect(result?.branches).toEqual([])
        expect(deleted).toHaveLength(0)
    })

    test('reports a branch with no pull request and commits ahead', async () => {
        const { api, deleted } = fakeApi({
            ahead: { 'app@wip': 4 },
            branches: { app: [branch('wip')] },
            repos: ['app'],
        })
        const [result] = await run(api, cleanup)

        expect(result?.unmerged).toEqual(['wip (4 ahead)'])
        expect(deleted).toHaveLength(0)
    })

    test('keeps a branch that moved on after its pull request', async () => {
        const { api, deleted } = fakeApi({
            ahead: { 'app@moved': 2 },
            branches: { app: [branch('moved', 'newer')] },
            pulls: { 'app@moved': [pull('older')] },
            repos: ['app'],
        })
        const [result] = await run(api, cleanup)

        expect(result?.unmerged).toEqual(['moved (2 ahead)'])
        expect(deleted).toHaveLength(0)
    })

    test('leaves a branch with no pull request and nothing ahead alone', async () => {
        const { api, deleted } = fakeApi({
            branches: { app: [branch('same')] },
            repos: ['app'],
        })
        const [result] = await run(api, cleanup)

        expect(result?.branches).toEqual([])
        expect(result?.unmerged).toEqual([])
        expect(deleted).toHaveLength(0)
    })
})
