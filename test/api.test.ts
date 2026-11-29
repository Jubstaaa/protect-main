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
