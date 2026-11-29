import { describe, expect, test } from 'vitest'

import type { Options } from '../src/protect.js'

import { protect, run } from '../src/protect.js'
import { fakeApi } from './fake-api.js'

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
    repos: [],
    requiredChecks: [],
    requireMetadata: true,
    requirePullRequest: true,
    securityFeatures: true,
    skipRepos: [],
    strictChecks: false,
}

const required: Options = { ...options, requiredChecks: ['check'] }

describe('protect', () => {
    test('creates a ruleset where there is none', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
        })
        const result = await protect(api, 'app', false, required, 'main')
        expect(result).toEqual({
            action: 'create',
            branches: [],
            checks: ['check'],
            missing: [],
            private: false,
            repo: 'app',
            settings: [],
            unavailable: [],
            unmerged: [],
            violations: [],
        })
        expect(written[0]?.id).toBeUndefined()
        expect(JSON.stringify(written[0]?.body)).toContain(
            '"strict_required_status_checks_policy":false'
        )
    })

    test('updates the ruleset it already created', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(api, 'app', false, required, 'main')
        expect(result.action).toBe('update')
        expect(written[0]?.id).toBe(7)
    })

    test('a dry run writes nothing', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
        })
        const result = await protect(
            api,
            'app',
            false,
            { ...required, apply: false },
            'main'
        )
        expect(result.checks).toEqual(['check'])
        expect(written).toHaveLength(0)
    })

    test('the required checks do not depend on what pull requests ran', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check', 'auto-merge'] },
        })
        await protect(api, 'app', false, required, 'main')
        expect(JSON.stringify(written[0]?.body)).not.toContain('auto-merge')
    })

    test('a check reported on the latest pull request head is enough', async () => {
        const { api, written } = fakeApi({
            checks: { 'app@abc': ['check'] },
            heads: { app: ['abc'] },
        })
        const result = await protect(api, 'app', false, required, 'main')
        expect(result.action).toBe('create')
        expect(written).toHaveLength(1)
    })

    test('a required check nobody reported leaves the ruleset untouched', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['build'] },
            heads: { app: ['abc'] },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(api, 'app', false, required, 'main')
        expect(result).toMatchObject({ action: 'skip', missing: ['check'] })
        expect(written).toHaveLength(0)
    })

    test('every required name must exist, not just one', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
        })
        const result = await protect(
            api,
            'app',
            false,
            { ...required, requiredChecks: ['check', 'image'] },
            'main'
        )
        expect(result.missing).toEqual(['image'])
        expect(written).toHaveLength(0)
    })

    test('no required checks skips the verification and writes a ruleset without them', async () => {
        const { api, written } = fakeApi({})
        const result = await protect(api, 'app', false, options, 'main')
        expect(result.missing).toEqual([])
        expect(JSON.stringify(written[0]?.body)).not.toContain(
            'required_status_checks'
        )
    })

    test('strict-checks is passed to the ruleset', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
        })
        await protect(
            api,
            'app',
            false,
            { ...required, strictChecks: true },
            'main'
        )
        expect(JSON.stringify(written[0]?.body)).toContain(
            '"strict_required_status_checks_policy":true'
        )
    })
})

describe('run', () => {
    test('walks every repository the account owns when none are named', async () => {
        const { api } = fakeApi({ repos: ['one', 'two'] })
        const results = await run(api, options)
        expect(results.map(result => result.repo)).toEqual(['one', 'two'])
    })

    test('skip-repos leaves the named repositories out, ignoring case', async () => {
        const { api } = fakeApi({ repos: ['one', 'Two', 'three'] })
        const results = await run(api, { ...options, skipRepos: ['two'] })
        expect(results.map(result => result.repo)).toEqual(['one', 'three'])
    })

    test('a repository left untouched still gets its settings checked', async () => {
        const { api, updated, written } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })
        const [result] = await run(api, required)
        expect(result?.action).toBe('skip')
        expect(result?.settings).toEqual(['delete_branch_on_merge'])
        expect(updated).toHaveLength(1)
        expect(written).toHaveLength(0)
    })

    test('one repository failing does not stop the rest', async () => {
        const { api } = fakeApi({
            failOn: ['two'],
            repos: ['one', 'two', 'three'],
        })
        const results = await run(api, options)
        expect(results.map(result => result.error ?? 'ok')).toEqual([
            'ok',
            'no administration access',
            'ok',
        ])
    })
})

describe('partial failure', () => {
    test('a failure after the ruleset and settings were written reports what was applied', async () => {
        const { api } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })
        api.updateActions = () => Promise.reject(new Error('403 forbidden'))
        api.actions = () =>
            Promise.resolve({
                allowed_actions: 'all',
                can_approve_pull_request_reviews: true,
                default_workflow_permissions: 'write',
                enabled: true,
                sha_pinning_required: false,
            })
        const [result] = await run(api, options)
        expect(result?.action).toBe('error')
        expect(result?.error).toContain('403')
        expect(result?.applied).toEqual(['ruleset', 'delete_branch_on_merge'])
    })
})

describe('read failures', () => {
    test('a repository whose checks cannot be read is reported, not quietly left alone', async () => {
        const { api, written } = fakeApi({ repos: ['locked'] })
        api.branchHeads = () =>
            Promise.reject(new Error('403 Resource not accessible'))
        const [result] = await run(api, required)
        expect(result?.error).toContain('403')
        expect(written).toHaveLength(0)
    })
})
