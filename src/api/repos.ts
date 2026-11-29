import type { Client } from './client.js'
import type { Api, RepoRef } from './types.js'

interface RepoListing {
    archived: boolean
    fork: boolean
    name: string
    owner: { login: string }
    private: boolean
}

export function reposApi(
    octokit: Client,
    owner: string
): Pick<Api, 'ownRepos' | 'settings' | 'updateSettings' | 'visibility'> {
    return {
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
    }
}

async function installationRepos(octokit: Client): Promise<RepoListing[]> {
    return octokit.paginate(octokit.apps.listReposAccessibleToInstallation, {
        per_page: 100,
    })
}
