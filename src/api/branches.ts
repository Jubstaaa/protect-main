import { RequestError } from '@octokit/request-error'

import type { Client } from './client.js'
import type { Api } from './types.js'

export function branchesApi(
    octokit: Client,
    owner: string
): Pick<Api, 'ahead' | 'branches' | 'branchPulls' | 'deleteBranch'> {
    return {
        ahead: async (repo, base, head) => {
            try {
                const { data } = await octokit.repos.compareCommitsWithBasehead(
                    { basehead: `${base}...${head}`, owner, per_page: 1, repo }
                )

                return data.ahead_by
            } catch (error) {
                if (!(error instanceof RequestError) || error.status !== 404) {
                    throw error
                }

                const commits = await octokit.paginate(
                    octokit.repos.listCommits,
                    { owner, per_page: 100, repo, sha: head }
                )

                return commits.length
            }
        },
        branches: async repo => {
            const branches = await octokit.paginate(
                octokit.repos.listBranches,
                { owner, per_page: 100, repo }
            )

            return branches.map(branch => ({
                name: branch.name,
                protected: branch.protected,
                sha: branch.commit.sha,
            }))
        },
        branchPulls: async (repo, branch) => {
            const { data } = await octokit.pulls.list({
                direction: 'desc',
                head: `${owner}:${branch}`,
                owner,
                per_page: 100,
                repo,
                sort: 'created',
                state: 'all',
            })

            return data.map(pull => ({
                headSha: pull.head.sha,
                open: pull.state === 'open',
            }))
        },
        deleteBranch: async (repo, branch) => {
            await octokit.git.deleteRef({
                owner,
                ref: `heads/${branch}`,
                repo,
            })
        },
    }
}
