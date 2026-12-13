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
            removed: [],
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

    test('a required check nobody reported still gets the other rules', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['build'] },
            heads: { app: ['abc'] },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(api, 'app', false, required, 'main')

        expect(result).toMatchObject({ action: 'update', missing: ['check'] })
        const body = JSON.stringify(written[0]?.body)

        expect(body).toContain('"type":"deletion"')
        expect(body).toContain('"type":"pull_request"')
        expect(body).not.toContain('required_status_checks')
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
        expect(JSON.stringify(written[0]?.body)).not.toContain(
            'required_status_checks'
        )
    })

    test('a ruleset GitHub already holds as wanted is not rewritten', async () => {
        const { api, written } = fakeApi({
            rulesetBodies: {
                'app@7': {
                    bypass_actors: [],
                    conditions: {
                        ref_name: { exclude: [], include: ['~DEFAULT_BRANCH'] },
                    },
                    enforcement: 'active',
                    name: 'protect-main',
                    rules: [
                        { type: 'deletion' },
                        { type: 'non_fast_forward' },
                        {
                            parameters: {
                                allowed_merge_methods: [
                                    'merge',
                                    'squash',
                                    'rebase',
                                ],
                                dismiss_stale_reviews_on_push: false,
                                require_code_owner_review: false,
                                require_extra_approval_for_unattributed_changes: true,
                                require_last_push_approval: false,
                                required_approving_review_count: 0,
                                required_review_thread_resolution: false,
                                required_reviewers: [],
                            },
                            type: 'pull_request',
                        },
                    ],
                    target: 'branch',
                },
            },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(api, 'app', false, options, 'main')

        expect(result.action).toBe('unchanged')
        expect(written).toHaveLength(0)
    })

    test('an extra rule parameter that weakens the rule counts as drift', async () => {
        const { api, written } = fakeApi({
            branchHeads: { 'app@main': 'm1' },
            checks: { 'app@m1': ['check'] },
            rulesetBodies: {
                'app@7': {
                    bypass_actors: [],
                    conditions: {
                        ref_name: { exclude: [], include: ['~DEFAULT_BRANCH'] },
                    },
                    enforcement: 'active',
                    rules: [
                        { type: 'deletion' },
                        { type: 'non_fast_forward' },
                        {
                            parameters: {
                                do_not_enforce_on_create: true,
                                required_status_checks: [{ context: 'check' }],
                                strict_required_status_checks_policy: false,
                            },
                            type: 'required_status_checks',
                        },
                    ],
                    target: 'branch',
                },
            },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(
            api,
            'app',
            false,
            { ...required, requirePullRequest: false },
            'main'
        )

        expect(result.action).toBe('update')
        expect(written[0]?.id).toBe(7)
    })

    test('an extra bypass actor on the ruleset counts as drift', async () => {
        const { api, written } = fakeApi({
            rulesetBodies: {
                'app@7': {
                    bypass_actors: [
                        {
                            actor_id: 1,
                            actor_type: 'Integration',
                            bypass_mode: 'always',
                        },
                    ],
                },
            },
            rulesets: { app: [{ id: 7, name: 'protect-main' }] },
        })
        const result = await protect(api, 'app', false, options, 'main')

        expect(result.action).toBe('update')
        expect(written[0]?.id).toBe(7)
    })

    test('a release App gets a tag ruleset it alone can bypass', async () => {
        const { api, written } = fakeApi({})
        const result = await protect(api, 'app', false, options, 'main', 42)

        expect(result.tags).toBe('create')
        const tags = written.find(w => w.body.target === 'tag')?.body

        expect(tags).toMatchObject({
            bypass_actors: [
                {
                    actor_id: 42,
                    actor_type: 'Integration',
                    bypass_mode: 'always',
                },
            ],
            conditions: { ref_name: { include: ['~ALL'] } },
            name: 'protect-main-tags',
            rules: [
                { type: 'creation' },
                { type: 'deletion' },
                { type: 'update' },
            ],
        })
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

describe('tag ruleset', () => {
    test('a release App not installed on the repository is reported, not a failure', async () => {
        const { api, written } = fakeApi({})
        const write = api.write

        api.write = (repo, body, id) =>
            body.target === 'tag'
                ? Promise.reject(
                      Object.assign(new Error('Validation Failed'), {
                          status: 422,
                      })
                  )
                : write(repo, body, id)
        const result = await protect(api, 'app', false, options, 'main', 42)

        expect(result).toMatchObject({
            action: 'create',
            unavailable: ['tag ruleset'],
        })
        expect(result.tags).toBeUndefined()
        expect(written).toHaveLength(1)
    })
})

describe('remove-rulesets', () => {
    const existing = {
        app: [
            { id: 1, name: 'protect-main', target: 'branch' },
            { id: 2, name: 'protect-release-tags', target: 'tag' },
            { id: 3, name: 'protect main', target: 'branch' },
        ],
    }
    const retiring: Options = {
        ...options,
        removeRulesets: [
            'protect-release-tags',
            'protect main',
            'protect-main',
        ],
    }

    test('removes the named rulesets once the tag ruleset is in place, never a managed one', async () => {
        const { api, removed } = fakeApi({ rulesets: existing })
        const result = await protect(api, 'app', false, retiring, 'main', 42)

        expect(result.removed).toEqual(['protect-release-tags', 'protect main'])
        expect(removed).toEqual(['app@2', 'app@3'])
    })

    test('keeps a tag ruleset when no managed tag ruleset replaces it', async () => {
        const { api, removed } = fakeApi({ rulesets: existing })
        const result = await protect(api, 'app', false, retiring, 'main')

        expect(result.removed).toEqual(['protect main'])
        expect(removed).toEqual(['app@3'])
    })

    test('keeps a tag ruleset when the tag ruleset is unavailable', async () => {
        const { api, removed } = fakeApi({ rulesets: existing })
        const write = api.write

        api.write = (repo, body, id) =>
            body.target === 'tag'
                ? Promise.reject(
                      Object.assign(new Error('Validation Failed'), {
                          status: 422,
                      })
                  )
                : write(repo, body, id)
        const result = await protect(api, 'app', false, retiring, 'main', 42)

        expect(result.removed).toEqual(['protect main'])
        expect(removed).toEqual(['app@3'])
    })

    test('a dry run reports without deleting', async () => {
        const { api, removed } = fakeApi({ rulesets: existing })
        const result = await protect(
            api,
            'app',
            false,
            { ...retiring, apply: false },
            'main',
            42
        )

        expect(result.removed).toEqual(['protect-release-tags', 'protect main'])
        expect(removed).toEqual([])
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

    test('a repository missing a check still gets its settings checked', async () => {
        const { api, updated } = fakeApi({
            repos: ['app'],
            settings: { app: { delete_branch_on_merge: false } },
        })
        const [result] = await run(api, required)

        expect(result?.missing).toEqual(['check'])
        expect(result?.settings).toEqual(['delete_branch_on_merge'])
        expect(updated).toHaveLength(1)
    })

    test('release-app resolves the App once and protects tags everywhere', async () => {
        const { api, written } = fakeApi({ repos: ['one', 'two'] })
        const appId = api.appId
        let lookups = 0

        api.appId = slug => {
            lookups += 1

            return appId(slug)
        }

        const results = await run(api, {
            ...options,
            releaseApp: 'release-app',
        })

        expect(lookups).toBe(1)
        expect(results.map(result => result.tags)).toEqual(['create', 'create'])
        expect(written.filter(w => w.body.target === 'tag')).toHaveLength(2)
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
