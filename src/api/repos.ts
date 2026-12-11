import type { RepoSettings } from '../settings.js'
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
                async (error: unknown) => {
                    // A personal token cannot list installation repositories;
                    // any other failure (rate limit, 5xx) must surface.
                    if (!isNotInstallationToken(error)) throw error
                    return await octokit.paginate(
                        octokit.repos.listForAuthenticatedUser,
                        { affiliation: 'owner', per_page: 100 }
                    )
                }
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
                ...mergeSettings(data),
                default_branch: data.default_branch,
                delete_branch_on_merge: data.delete_branch_on_merge ?? false,
                description: data.description ?? '',
                has_discussions: data.has_discussions,
                has_projects: data.has_projects,
                has_wiki: data.has_wiki,
                homepage: data.homepage ?? '',
                ...scanning(data.security_and_analysis),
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

function isNotInstallationToken(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false
    const { message, status } = error as { message?: unknown; status?: unknown }
    return (
        (status === 401 || status === 403) &&
        typeof message === 'string' &&
        /installation/i.test(message)
    )
}

function mergeSettings(data: {
    allow_auto_merge?: boolean
    allow_merge_commit?: boolean
    allow_rebase_merge?: boolean
    allow_squash_merge?: boolean
    allow_update_branch?: boolean
}): Pick<
    RepoSettings,
    | 'allow_auto_merge'
    | 'allow_merge_commit'
    | 'allow_rebase_merge'
    | 'allow_squash_merge'
    | 'allow_update_branch'
> {
    return {
        allow_auto_merge: data.allow_auto_merge ?? false,
        allow_merge_commit: data.allow_merge_commit ?? true,
        allow_rebase_merge: data.allow_rebase_merge ?? true,
        allow_squash_merge: data.allow_squash_merge ?? true,
        allow_update_branch: data.allow_update_branch ?? false,
    }
}

function scanning(
    analysis: null | Record<string, unknown> | undefined
): Pick<RepoSettings, 'secret_scanning' | 'secret_scanning_push_protection'> {
    const enabled = (feature: string): boolean =>
        (analysis?.[feature] as undefined | { status?: string })?.status ===
        'enabled'

    return {
        secret_scanning: enabled('secret_scanning'),
        secret_scanning_push_protection: enabled(
            'secret_scanning_push_protection'
        ),
    }
}
