import { afterEach, describe, expect, it, vi } from 'vitest'

import { createApi } from '../src/api.js'

const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' },
        status,
    })

const stubFetch = (handler: (url: string) => Promise<Response> | Response) => {
    const fetchMock = vi.fn((input: Request | string | URL) =>
        Promise.resolve(
            handler(String(input instanceof Request ? input.url : input))
        )
    )

    vi.stubGlobal('fetch', fetchMock)

    return fetchMock
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('createApi ahead', () => {
    it('counts the commits when the compare endpoint answers 404', async () => {
        stubFetch(url =>
            url.includes('/compare/')
                ? reply(404, { message: 'Not Found' })
                : reply(200, [{ sha: 'a' }, { sha: 'b' }, { sha: 'c' }])
        )

        const api = createApi('token', 'me')

        expect(await api.ahead('app', 'main', 'feature')).toBe(3)
    })

    it('rethrows other API errors', async () => {
        stubFetch(() => reply(500, { message: 'boom' }))

        const api = createApi('token', 'me')

        await expect(api.ahead('app', 'main', 'feature')).rejects.toThrow(
            'boom'
        )
    })
})

describe('createApi check verification', () => {
    it('lists job names of the runs on a commit, skipping skipped jobs', async () => {
        stubFetch(url =>
            url.includes('/actions/runs?')
                ? reply(200, { total_count: 1, workflow_runs: [{ id: 5 }] })
                : reply(200, {
                      jobs: [
                          { conclusion: 'success', name: 'check / gate' },
                          { conclusion: 'success', name: 'check' },
                          { conclusion: 'skipped', name: 'auto-merge' },
                      ],
                      total_count: 3,
                  })
        )

        const api = createApi('token', 'me')

        expect(await api.checkRuns('app', 'abc')).toEqual([
            'check / gate',
            'check',
        ])
    })

    it('reads the branch head from its latest workflow run without the commits API', async () => {
        const calls: string[] = []

        stubFetch(url => {
            calls.push(url)

            return reply(200, {
                total_count: 1,
                workflow_runs: [{ head_sha: 'abc', id: 5 }],
            })
        })

        const api = createApi('token', 'me')

        expect(await api.branchHeads('app', 'main')).toEqual(['abc'])
        const url = calls[0] ?? ''

        expect(url).toContain('/actions/runs')
        expect(url).toContain('branch=main')
    })

    it('a branch with no runs has no head', async () => {
        stubFetch(() => reply(200, { total_count: 0, workflow_runs: [] }))

        const api = createApi('token', 'me')

        expect(await api.branchHeads('app', 'main')).toEqual([])
    })

    it('takes the latest open and the latest merged pull request heads', async () => {
        const calls: string[] = []

        stubFetch(url => {
            calls.push(url)

            return url.includes('state=open')
                ? reply(200, [{ head: { sha: 'o1' }, merged_at: null }])
                : reply(200, [
                      { head: { sha: 'x1' }, merged_at: null },
                      { head: { sha: 'm1' }, merged_at: '2026-01-01' },
                  ])
        })

        const api = createApi('token', 'me')

        expect(await api.latestPullHeads('app')).toEqual(['o1', 'm1'])
        expect(calls.some(url => url.includes('/commits'))).toBe(false)
    })
})

describe('createApi hardening', () => {
    it('reads the Actions permissions from both endpoints', async () => {
        stubFetch(url =>
            url.endsWith('/actions/permissions/workflow')
                ? reply(200, {
                      can_approve_pull_request_reviews: true,
                      default_workflow_permissions: 'write',
                  })
                : reply(200, {
                      allowed_actions: 'selected',
                      enabled: true,
                      sha_pinning_required: true,
                  })
        )

        const api = createApi('token', 'me')

        expect(await api.actions('app')).toEqual({
            allowed_actions: 'selected',
            can_approve_pull_request_reviews: true,
            default_workflow_permissions: 'write',
            enabled: true,
            sha_pinning_required: true,
        })
    })

    it('puts the existing allowed actions back with the pinning requirement', async () => {
        const fetchMock = stubFetch(() => new Response(null, { status: 204 }))
        const api = createApi('token', 'me')

        await api.updateActions(
            'app',
            { sha_pinning_required: true },
            {
                allowed_actions: 'selected',
                can_approve_pull_request_reviews: false,
                default_workflow_permissions: 'read',
                enabled: true,
                sha_pinning_required: false,
            }
        )
        const init = fetchMock.mock.calls[0] as unknown as [
            unknown,
            { body: string },
        ]

        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(JSON.parse(init[1].body)).toEqual({
            allowed_actions: 'selected',
            enabled: true,
            sha_pinning_required: true,
        })
    })

    it('sends the patch values for the workflow permissions', async () => {
        const fetchMock = stubFetch(() => new Response(null, { status: 204 }))

        await createApi('token', 'me').updateActions(
            'app',
            {
                can_approve_pull_request_reviews: false,
                default_workflow_permissions: 'read',
            },
            {
                allowed_actions: 'all',
                can_approve_pull_request_reviews: true,
                default_workflow_permissions: 'write',
                enabled: true,
                sha_pinning_required: true,
            }
        )
        const init = fetchMock.mock.calls[0] as unknown as [
            unknown,
            { body: string },
        ]

        expect(JSON.parse(init[1].body)).toEqual({
            can_approve_pull_request_reviews: false,
            default_workflow_permissions: 'read',
        })
    })

    it('reads vulnerability alerts as on for 204 and off for 404', async () => {
        stubFetch(() => new Response(null, { status: 204 }))
        expect(await createApi('token', 'me').vulnerabilityAlerts('app')).toBe(
            true
        )

        stubFetch(() => reply(404, { message: 'Not Found' }))
        expect(await createApi('token', 'me').vulnerabilityAlerts('app')).toBe(
            false
        )
    })

    it('rethrows other errors from the alerts read', async () => {
        stubFetch(() => reply(500, { message: 'boom' }))
        await expect(
            createApi('token', 'me').vulnerabilityAlerts('app')
        ).rejects.toThrow('boom')
    })

    it('reports a feature answered with 403 or 422 as unavailable and goes on', async () => {
        const calls: string[] = []

        stubFetch(url => {
            calls.push(url)

            if (url.endsWith('/vulnerability-alerts')) {
                return new Response(null, { status: 204 })
            }

            return reply(422, { message: 'Secret scanning is not available' })
        })

        const api = createApi('token', 'me')

        expect(
            await api.enableSecurity('app', [
                'vulnerability_alerts',
                'secret_scanning',
                'secret_scanning_push_protection',
            ])
        ).toEqual(['secret_scanning', 'secret_scanning_push_protection'])
        expect(calls).toHaveLength(3)
    })

    it('treats 403 as unavailable too', async () => {
        stubFetch(() => reply(403, { message: 'Forbidden' }))
        expect(
            await createApi('token', 'me').enableSecurity('app', [
                'vulnerability_alerts',
            ])
        ).toEqual(['vulnerability_alerts'])
    })

    it('still fails the run on any other error', async () => {
        stubFetch(() => reply(500, { message: 'boom' }))
        await expect(
            createApi('token', 'me').enableSecurity('app', ['secret_scanning'])
        ).rejects.toThrow('boom')
    })
})

describe('createApi ownRepos', () => {
    const repo = (name: string) => ({
        archived: false,
        fork: false,
        name,
        owner: { login: 'me' },
        private: false,
    })

    it('falls back to the user listing for a token that is not an installation token', async () => {
        stubFetch(url =>
            url.includes('/installation/repositories')
                ? reply(403, {
                      message:
                          'You must authenticate with an installation access token in order to list repositories for an installation.',
                  })
                : reply(200, [repo('app')])
        )

        const api = createApi('token', 'me')

        expect(await api.ownRepos()).toEqual([{ name: 'app', private: false }])
    })

    it('surfaces any other failure of the installation listing', async () => {
        const fetchMock = stubFetch(url =>
            url.includes('/installation/repositories')
                ? reply(500, { message: 'boom' })
                : reply(200, [repo('app')])
        )

        const api = createApi('token', 'me')

        await expect(api.ownRepos()).rejects.toThrow('boom')
        expect(
            fetchMock.mock.calls.some(([input]) =>
                String(input instanceof Request ? input.url : input).includes(
                    '/user/repos'
                )
            )
        ).toBe(false)
    })
})

describe('createApi rulesets', () => {
    it('resolves an App slug to its id', async () => {
        stubFetch(() => reply(200, { id: 42, slug: 'release-app' }))

        const api = createApi('token', 'me')

        expect(await api.appId('release-app')).toBe(42)
    })
})
