import { describe, expect, test } from 'vitest'

import type { Options } from '../src/protect.js'

import { actionsPatch, securityDrift } from '../src/hardening.js'
import { run } from '../src/protect.js'
import { settingsPatch } from '../src/settings.js'
import { compliant, compliantActions, fakeApi } from './fake-api.js'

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

const drifted = {
    allow_auto_merge: false,
    allow_update_branch: false,
    has_discussions: true,
    has_projects: true,
    has_wiki: true,
}

describe('repository features', () => {
    test('a compliant repository needs no feature change', () => {
        expect(settingsPatch(compliant, options)).toEqual({})
    })

    test('turns the wiki, projects and discussions off and the two merge helpers on', () => {
        expect(settingsPatch({ ...compliant, ...drifted }, options)).toEqual({
            allow_auto_merge: true,
            allow_update_branch: true,
            has_discussions: false,
            has_projects: false,
            has_wiki: false,
        })
    })

    test('each feature is only enforced when its input is on', () => {
        const off = {
            ...options,
            allowAutoMerge: false,
            allowUpdateBranch: false,
            disableDiscussions: false,
            disableProjects: false,
            disableWiki: false,
        }

        expect(settingsPatch({ ...compliant, ...drifted }, off)).toEqual({})
    })

    test('a run writes the feature drift in one update and a dry run only reports it', async () => {
        const state = { repos: ['app'], settings: { app: drifted } }
        const applied = fakeApi(state)
        const [result] = await run(applied.api, options)

        expect([...(result?.settings ?? [])].sort()).toEqual([
            'allow_auto_merge',
            'allow_update_branch',
            'has_discussions',
            'has_projects',
            'has_wiki',
        ])
        expect(applied.updated).toHaveLength(1)

        const dry = fakeApi(state)
        const [preview] = await run(dry.api, { ...options, apply: false })

        expect(preview?.settings).toHaveLength(5)
        expect(dry.updated).toHaveLength(0)
    })
})

describe('security features', () => {
    test('nothing is missing on a secured repository', () => {
        expect(securityDrift(compliant, true)).toEqual([])
    })

    test('lists every feature that is off, alerts first', () => {
        expect(
            securityDrift(
                {
                    secret_scanning: false,
                    secret_scanning_push_protection: false,
                },
                false
            )
        ).toEqual([
            'vulnerability_alerts',
            'secret_scanning',
            'secret_scanning_push_protection',
        ])
    })

    test('enables what is missing when applying', async () => {
        const { api, secured } = fakeApi({
            alerts: { app: false },
            repos: ['app'],
            settings: { app: { secret_scanning_push_protection: false } },
        })
        const [result] = await run(api, options)

        expect(secured).toEqual([
            {
                features: [
                    'vulnerability_alerts',
                    'secret_scanning_push_protection',
                ],
                repo: 'app',
            },
        ])
        expect(result?.settings).toEqual([
            'vulnerability_alerts',
            'secret_scanning_push_protection',
        ])
        expect(result?.unavailable).toEqual([])
    })

    test('a dry run reports the drift and enables nothing', async () => {
        const { api, secured } = fakeApi({
            alerts: { app: false },
            repos: ['app'],
        })
        const [result] = await run(api, { ...options, apply: false })

        expect(result?.settings).toEqual(['vulnerability_alerts'])
        expect(secured).toHaveLength(0)
    })

    test('an unavailable feature is reported, not failed, and the rest still apply', async () => {
        const { api, hardened } = fakeApi({
            actions: { app: { sha_pinning_required: false } },
            repos: ['app', 'other'],
            settings: {
                app: {
                    secret_scanning: false,
                    secret_scanning_push_protection: false,
                },
            },
            unavailable: {
                app: ['secret_scanning', 'secret_scanning_push_protection'],
            },
        })
        const [app, other] = await run(api, options)

        expect(app?.error).toBeUndefined()
        expect(app?.unavailable).toEqual([
            'secret_scanning',
            'secret_scanning_push_protection',
        ])
        expect(app?.settings).toEqual(['sha_pinning_required'])
        expect(hardened).toHaveLength(1)
        expect(other?.unavailable).toEqual([])
    })

    test('security-features off skips the reads and writes', async () => {
        const { api, secured } = fakeApi({
            alerts: { app: false },
            repos: ['app'],
            settings: { app: { secret_scanning: false } },
        })
        const [result] = await run(api, {
            ...options,
            securityFeatures: false,
        })

        expect(result?.settings).toEqual([])
        expect(secured).toHaveLength(0)
    })
})

describe('actions hardening', () => {
    test('a hardened repository needs no change', () => {
        expect(actionsPatch(compliantActions)).toEqual({})
    })

    test('flags every setting that is off', () => {
        expect(
            actionsPatch({
                allowed_actions: 'selected',
                can_approve_pull_request_reviews: true,
                default_workflow_permissions: 'write',
                enabled: false,
                sha_pinning_required: false,
            })
        ).toEqual({
            actions_enabled: true,
            can_approve_pull_request_reviews: false,
            default_workflow_permissions: 'read',
            sha_pinning_required: true,
        })
    })

    test('writes the patch with the repository state, leaving allowed actions to the api', async () => {
        const { api, hardened } = fakeApi({
            actions: {
                app: {
                    allowed_actions: 'selected',
                    default_workflow_permissions: 'write',
                },
            },
            repos: ['app'],
        })
        const [result] = await run(api, options)

        expect(result?.settings).toEqual(['default_workflow_permissions'])
        expect(hardened[0]?.patch).toEqual({
            default_workflow_permissions: 'read',
        })
        expect(hardened[0]?.current.allowed_actions).toBe('selected')
    })

    test('a dry run reports the drift and writes nothing', async () => {
        const { api, hardened } = fakeApi({
            actions: { app: { can_approve_pull_request_reviews: true } },
            repos: ['app'],
        })
        const [result] = await run(api, { ...options, apply: false })

        expect(result?.settings).toEqual(['can_approve_pull_request_reviews'])
        expect(hardened).toHaveLength(0)
    })

    test('actions-hardening off leaves the Actions settings alone', async () => {
        const { api, hardened } = fakeApi({
            actions: { app: { enabled: false } },
            repos: ['app'],
        })
        const [result] = await run(api, {
            ...options,
            actionsHardening: false,
        })

        expect(result?.settings).toEqual([])
        expect(hardened).toHaveLength(0)
    })
})
