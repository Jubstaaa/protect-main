import type { Client } from './client.js'
import type { Api } from './types.js'

export function pullsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'checkRuns' | 'latestPullHeads'> {
    return {
        checkRuns: async (repo, ref) => {
            const runs = await octokit.paginate(octokit.checks.listForRef, {
                owner,
                per_page: 100,
                ref,
                repo,
            })

            return runs.map(run => run.name)
        },
        latestPullHeads: async repo => {
            const heads: string[] = []
            for (const state of ['open', 'closed'] as const) {
                const { data } = await octokit.pulls.list({
                    direction: 'desc',
                    owner,
                    per_page: 20,
                    repo,
                    sort: 'updated',
                    state,
                })
                const latest = data.find(
                    pull => state === 'open' || pull.merged_at !== null
                )
                if (latest) heads.push(latest.head.sha)
            }

            return heads
        },
    }
}
