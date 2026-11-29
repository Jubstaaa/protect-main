import { throttling } from '@octokit/plugin-throttling'
import { Octokit } from '@octokit/rest'

import type { Job, Ruleset, RulesetBody } from './rules.js'
import type { RepoSettings, SettingsPatch } from './settings.js'

export interface Api {
    ahead: (repo: string, base: string, head: string) => Promise<number>
    branches: (repo: string) => Promise<Branch[]>
    branchPulls: (repo: string, branch: string) => Promise<BranchPull[]>
    deleteBranch: (repo: string, branch: string) => Promise<void>
    jobs: (repo: string, sha: string) => Promise<Job[]>
    mergedPullHeads: (repo: string) => Promise<string[]>
    ownRepos: () => Promise<RepoRef[]>
    ruleset: (repo: string, id: number) => Promise<Ruleset>
    rulesets: (repo: string) => Promise<Ruleset[]>
    settings: (repo: string) => Promise<RepoSettings>
    updateSettings: (repo: string, patch: SettingsPatch) => Promise<void>
    visibility: (names: string[]) => Promise<RepoRef[]>
    write: (repo: string, body: RulesetBody, id?: number) => Promise<void>
}

export interface Branch {
    name: string
    protected: boolean
    sha: string
}

export interface BranchPull {
    headSha: string
    open: boolean
}

export interface RepoRef {
    name: string
    private: boolean
}

const Throttled = Octokit.plugin(throttling)

interface RepoListing {
    archived: boolean
    fork: boolean
    name: string
    owner: { login: string }
    private: boolean
}

export function createApi(token: string, owner: string): Api {
    const octokit = new Throttled({
        auth: token,
        throttle: {
            onRateLimit: (retryAfter, options, _octokit, retryCount) =>
                retryCount < 2,
            onSecondaryRateLimit: (retryAfter, options, _octokit, retryCount) =>
                retryCount < 2,
        },
    })

    return {
        ahead: async (repo, base, head) => {
            try {
                const { data } = await octokit.repos.compareCommitsWithBasehead(
                    { basehead: `${base}...${head}`, owner, per_page: 1, repo }
                )

                return data.ahead_by
            } catch (error) {
                if ((error as { status?: number }).status !== 404) throw error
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
        ownRepos: async () => {
            const repos = await installationRepos(octokit).catch(
                async () =>
                    await octokit.paginate(
                        octokit.repos.listForAuthenticatedUser,
                        { affiliation: 'owner', per_page: 100 }
                    )
            )

            return repos
                .filter(repo => !repo.archived && !repo.fork)
                .filter(
                    repo =>
                        repo.owner.login.toLowerCase() === owner.toLowerCase()
                )
                .map(repo => ({ name: repo.name, private: repo.private }))
                .sort((left, right) => left.name.localeCompare(right.name))
        },
        ruleset: async (repo, id) => {
            const response = await octokit.request(
                'GET /repos/{owner}/{repo}/rulesets/{id}',
                { id, owner, repo }
            )

            const ruleset: unknown = response.data

            return ruleset as Ruleset
        },
        rulesets: async repo => {
            const response = await octokit.request(
                'GET /repos/{owner}/{repo}/rulesets',
                { owner, repo }
            )
            const rulesets: unknown = response.data

            return rulesets as Ruleset[]
        },
        settings: async repo => {
            const { data } = await octokit.repos.get({ owner, repo })

            return {
                allow_merge_commit: data.allow_merge_commit ?? true,
                allow_rebase_merge: data.allow_rebase_merge ?? true,
                allow_squash_merge: data.allow_squash_merge ?? true,
                default_branch: data.default_branch,
                delete_branch_on_merge: data.delete_branch_on_merge ?? false,
                description: data.description ?? '',
                homepage: data.homepage ?? '',
                squash_merge_commit_message:
                    data.squash_merge_commit_message ?? '',
                squash_merge_commit_title: data.squash_merge_commit_title ?? '',
                topics: data.topics ?? [],
            }
        },
        updateSettings: async (repo, patch) => {
            await octokit.repos.update({ ...patch, owner, repo })
        },
        visibility: async names => {
            const refs: RepoRef[] = []
            for (const name of names) {
                const { data } = await octokit.repos.get({ owner, repo: name })
                refs.push({ name, private: data.private })
            }

            return refs
        },
        write: async (repo, body, id) => {
            await octokit.request(
                id === undefined
                    ? 'POST /repos/{owner}/{repo}/rulesets'
                    : 'PUT /repos/{owner}/{repo}/rulesets/{id}',
                { ...body, id, owner, repo } as never
            )
        },
    }
}

async function installationRepos(
    octokit: InstanceType<typeof Throttled>
): Promise<RepoListing[]> {
    return octokit.paginate(octokit.apps.listReposAccessibleToInstallation, {
        per_page: 100,
    })
}
