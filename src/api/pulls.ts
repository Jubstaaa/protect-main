import type { Client } from './client.js'
import type { Api } from './types.js'

export function pullsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'checkRuns' | 'latestPullHeads'> {
    return {
        checkRuns: async (repo, ref) => {
            const { data: commit } = await octokit.repos.getCommit({
                owner,
                per_page: 1,
                ref,
                repo,
            })
            const { data } = await octokit.actions.listWorkflowRunsForRepo({
                head_sha: commit.sha,
                owner,
                per_page: 20,
                repo,
            })
            const names: string[] = []
            for (const run of data.workflow_runs) {
                const { data: listed } =
                    await octokit.actions.listJobsForWorkflowRun({
                        owner,
                        per_page: 100,
                        repo,
                        run_id: run.id,
                    })
                names.push(
                    ...listed.jobs
                        .filter(job => job.conclusion !== 'skipped')
                        .map(job => job.name)
                )
            }

            return names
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
