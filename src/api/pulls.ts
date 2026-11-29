import type { Job } from '../rules.js'
import type { Client } from './client.js'
import type { Api } from './types.js'

export function pullsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'jobs' | 'mergedPullHeads'> {
    return {
        jobs: async (repo, sha) => {
            const { data } = await octokit.actions.listWorkflowRunsForRepo({
                head_sha: sha,
                owner,
                per_page: 20,
                repo,
            })
            const jobs: Job[] = []
            for (const run of data.workflow_runs) {
                const listed = await octokit.actions.listJobsForWorkflowRun({
                    owner,
                    per_page: 100,
                    repo,
                    run_id: run.id,
                })
                jobs.push(...listed.data.jobs)
            }

            return jobs
        },
        mergedPullHeads: async repo => {
            const { data } = await octokit.pulls.list({
                direction: 'desc',
                owner,
                per_page: 20,
                repo,
                sort: 'updated',
                state: 'closed',
            })

            return data
                .filter(pull => pull.merged_at !== null)
                .map(pull => pull.head.sha)
        },
    }
}
