import type { Api, Branch, BranchPull } from '../src/api.js'
import type {
    ActionsPatch,
    ActionsState,
    SecurityFeature,
} from '../src/hardening.js'
import type { Ruleset, RulesetBody } from '../src/rules.js'
import type { RepoSettings, SettingsPatch } from '../src/settings.js'

export const compliantActions: ActionsState = {
    allowed_actions: 'all',
    can_approve_pull_request_reviews: false,
    default_workflow_permissions: 'read',
    enabled: true,
    sha_pinning_required: true,
}

export const compliant: RepoSettings = {
    allow_auto_merge: true,
    allow_merge_commit: false,
    allow_rebase_merge: false,
    allow_squash_merge: true,
    allow_update_branch: true,
    default_branch: 'main',
    delete_branch_on_merge: true,
    description: 'A tidy repository.',
    has_discussions: false,
    has_projects: false,
    has_wiki: false,
    homepage: 'https://example.com',
    secret_scanning: true,
    secret_scanning_push_protection: true,
    squash_merge_commit_message: 'PR_BODY',
    squash_merge_commit_title: 'PR_TITLE',
    topics: ['one', 'two', 'three'],
}

export interface FakeState {
    actions?: Record<string, Partial<ActionsState>>
    ahead?: Record<string, number>
    alerts?: Record<string, boolean>
    branches?: Record<string, Branch[]>
    branchHeads?: Record<string, string>
    checks?: Record<string, string[]>
    failOn?: string[]
    heads?: Record<string, string[]>
    privateRepos?: string[]
    pulls?: Record<string, BranchPull[]>
    repos?: string[]
    rulesetBodies?: Record<string, Partial<RulesetBody>>
    rulesets?: Record<string, Ruleset[]>
    settings?: Record<string, Partial<RepoSettings>>
    unavailable?: Record<string, SecurityFeature[]>
}

export interface Hardened {
    current: ActionsState
    patch: ActionsPatch
    repo: string
}

export interface Secured {
    features: SecurityFeature[]
    repo: string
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

export function fakeApi(state: FakeState): {
    api: Api
    deleted: string[]
    hardened: Hardened[]
    removed: string[]
    secured: Secured[]
    updated: Updated[]
    written: Written[]
} {
    const written: Written[] = []
    const updated: Updated[] = []
    const deleted: string[] = []
    const removed: string[] = []
    const hardened: Hardened[] = []
    const secured: Secured[] = []
    const api: Api = {
        actions: repo =>
            Promise.resolve({ ...compliantActions, ...state.actions?.[repo] }),
        ahead: (repo, _base, head) =>
            Promise.resolve(state.ahead?.[`${repo}@${head}`] ?? 0),
        appId: slug =>
            slug === 'release-app'
                ? Promise.resolve(42)
                : Promise.reject(new Error(`GitHub App ${slug} not found`)),
        branches: repo => Promise.resolve(state.branches?.[repo] ?? []),
        branchHeads: (repo, branch) => {
            const sha = state.branchHeads?.[`${repo}@${branch}`]

            return Promise.resolve(sha === undefined ? [] : [sha])
        },
        branchPulls: (repo, branch) =>
            Promise.resolve(state.pulls?.[`${repo}@${branch}`] ?? []),
        checkRuns: (repo, ref) =>
            Promise.resolve(state.checks?.[`${repo}@${ref}`] ?? []),
        deleteBranch: (repo, branch) => {
            deleted.push(`${repo}@${branch}`)

            return Promise.resolve()
        },
        deleteRuleset: (repo, id) => {
            removed.push(`${repo}@${String(id)}`)

            return Promise.resolve()
        },
        enableSecurity: (repo, features) => {
            secured.push({ features, repo })
            const blocked = state.unavailable?.[repo] ?? []

            return Promise.resolve(
                features.filter(feature => blocked.includes(feature))
            )
        },
        latestPullHeads: repo => Promise.resolve(state.heads?.[repo] ?? []),
        ownRepos: () =>
            Promise.resolve(
                (state.repos ?? []).map(name => ({
                    name,
                    private: state.privateRepos?.includes(name) ?? false,
                }))
            ),
        ruleset: (repo, id) =>
            Promise.resolve({
                conditions: { ref_name: { exclude: [], include: [] } },
                enforcement: 'disabled',
                name: '',
                rules: [],
                target: 'branch',
                ...state.rulesetBodies?.[`${repo}@${String(id)}`],
            }),
        rulesets: repo => {
            if (state.failOn?.includes(repo)) {
                return Promise.reject(new Error('no administration access'))
            }

            return Promise.resolve(state.rulesets?.[repo] ?? [])
        },
        settings: repo =>
            Promise.resolve({ ...compliant, ...state.settings?.[repo] }),
        updateActions: (repo, patch, current) => {
            hardened.push({ current, patch, repo })

            return Promise.resolve()
        },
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
        vulnerabilityAlerts: repo =>
            Promise.resolve(state.alerts?.[repo] ?? true),
        write: (repo, body, id) => {
            written.push({ body, id, repo })

            return Promise.resolve()
        },
    }

    return { api, deleted, hardened, removed, secured, updated, written }
}
