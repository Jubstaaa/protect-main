import type { Api, Branch, BranchPull } from '../src/api.js'
import type { Job, Ruleset, RulesetBody } from '../src/rules.js'
import type { RepoSettings, SettingsPatch } from '../src/settings.js'

export const compliant: RepoSettings = {
    allow_merge_commit: false,
    allow_rebase_merge: false,
    allow_squash_merge: true,
    default_branch: 'main',
    delete_branch_on_merge: true,
    description: 'A tidy repository.',
    homepage: 'https://example.com',
    squash_merge_commit_message: 'PR_BODY',
    squash_merge_commit_title: 'PR_TITLE',
    topics: ['one', 'two', 'three'],
}

export interface FakeState {
    ahead?: Record<string, number>
    branches?: Record<string, Branch[]>
    failOn?: string[]
    heads?: Record<string, string[]>
    jobs?: Record<string, Job[]>
    privateRepos?: string[]
    pulls?: Record<string, BranchPull[]>
    repos?: string[]
    rulesets?: Record<string, Ruleset[]>
    settings?: Record<string, Partial<RepoSettings>>
}

export interface Updated {
    patch: SettingsPatch
    repo: string
}

export interface Written {
    body: RulesetBody
    id: number | undefined
    repo: string
}

export function actionsRun(name: string, conclusion = 'success'): Job {
    return { conclusion, name }
}

export function fakeApi(state: FakeState): {
    api: Api
    deleted: string[]
    updated: Updated[]
    written: Written[]
} {
    const written: Written[] = []
    const updated: Updated[] = []
    const deleted: string[] = []
    const api: Api = {
        ahead: (repo, _base, head) =>
            Promise.resolve(state.ahead?.[`${repo}@${head}`] ?? 0),
        branches: repo => Promise.resolve(state.branches?.[repo] ?? []),
        branchPulls: (repo, branch) =>
            Promise.resolve(state.pulls?.[`${repo}@${branch}`] ?? []),
        deleteBranch: (repo, branch) => {
            deleted.push(`${repo}@${branch}`)

            return Promise.resolve()
        },
        jobs: (repo, sha) =>
            Promise.resolve(state.jobs?.[`${repo}@${sha}`] ?? []),
        mergedPullHeads: repo => Promise.resolve(state.heads?.[repo] ?? []),
        ownRepos: () =>
            Promise.resolve(
                (state.repos ?? []).map(name => ({
                    name,
                    private: state.privateRepos?.includes(name) ?? false,
                }))
            ),
        ruleset: (repo, id) =>
            Promise.resolve(
                (state.rulesets?.[repo] ?? []).find(rule => rule.id === id) ?? {
                    id,
                    name: 'protect-main',
                }
            ),
        rulesets: repo => {
            if (state.failOn?.includes(repo)) {
                return Promise.reject(new Error('no administration access'))
            }

            return Promise.resolve(state.rulesets?.[repo] ?? [])
        },
        settings: repo =>
            Promise.resolve({ ...compliant, ...state.settings?.[repo] }),
        updateSettings: (repo, patch) => {
            updated.push({ patch, repo })

            return Promise.resolve()
        },
        visibility: names =>
            Promise.resolve(
                names.map(name => ({
                    name,
                    private: state.privateRepos?.includes(name) ?? false,
                }))
            ),
        write: (repo, body, id) => {
            written.push({ body, id, repo })

            return Promise.resolve()
        },
    }

    return { api, deleted, updated, written }
}
