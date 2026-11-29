import { throttling } from '@octokit/plugin-throttling'
import { Octokit } from '@octokit/rest'

const Throttled = Octokit.plugin(throttling)

export type Client = InstanceType<typeof Throttled>

export function createClient(token: string): Client {
    return new Throttled({
        auth: token,
        throttle: {
            onRateLimit: (_after, _options, _octokit, retryCount) =>
                retryCount < 2,
            onSecondaryRateLimit: (_after, _options, _octokit, retryCount) =>
                retryCount < 2,
        },
    })
}
