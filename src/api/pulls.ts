import type { Client } from './client.js'
import type { Api } from './types.js'

export function pullsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'branchHeads' | 'checkRuns' | 'latestPullHeads'> {
    return {
        branchHeads: async (repo, branch) => {
            const { data } = await octokit.actions.listWorkflowRunsForRepo({
                branch,
                owner,
                per_page: 1,
                repo,
            })

            return data.workflow_runs.map(run => run.head_sha)
        },
        checkRuns: async (repo, sha) => {
            const { data } = await octokit.actions.listWorkflowRunsForRepo({
                head_sha: sha,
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

                if (latest) {
                    heads.push(latest.head.sha)
                }
            }

            return heads
        },
    }
}
