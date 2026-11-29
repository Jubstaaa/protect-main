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

describe('createApi checkRuns', () => {
    it('lists job names of the runs on the commit, skipping skipped jobs', async () => {
        stubFetch(url => {
            if (url.includes('/commits/'))
                return reply(200, { commit: {}, files: [], sha: 'abc' })
            if (url.includes('/actions/runs?'))
                return reply(200, {
                    total_count: 1,
                    workflow_runs: [{ id: 5 }],
                })
            return reply(200, {
                jobs: [
                    { conclusion: 'success', name: 'check / gate' },
                    { conclusion: 'success', name: 'check' },
                    { conclusion: 'skipped', name: 'auto-merge' },
                ],
                total_count: 3,
            })
        })

        const api = createApi('token', 'me')
        expect(await api.checkRuns('app', 'main')).toEqual([
            'check / gate',
            'check',
        ])
    })
})
