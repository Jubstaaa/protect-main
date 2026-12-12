import type {
    ActionsPatch,
    ActionsState,
    SecurityFeature,
} from '../hardening.js'
import type { Ruleset, RulesetBody } from '../rules.js'
import type { RepoSettings, SettingsPatch } from '../settings.js'

export interface Api {
    actions: (repo: string) => Promise<ActionsState>
    ahead: (repo: string, base: string, head: string) => Promise<number>
    appId: (slug: string) => Promise<number>
    branches: (repo: string) => Promise<Branch[]>
    branchHeads: (repo: string, branch: string) => Promise<string[]>
    branchPulls: (repo: string, branch: string) => Promise<BranchPull[]>
    checkRuns: (repo: string, sha: string) => Promise<string[]>
    deleteBranch: (repo: string, branch: string) => Promise<void>
    deleteRuleset: (repo: string, id: number) => Promise<void>
    enableSecurity: (
        repo: string,
        features: SecurityFeature[]
    ) => Promise<SecurityFeature[]>
    latestPullHeads: (repo: string) => Promise<string[]>
    ownRepos: () => Promise<RepoRef[]>
    ruleset: (repo: string, id: number) => Promise<RulesetBody>
    rulesets: (repo: string) => Promise<Ruleset[]>
    settings: (repo: string) => Promise<RepoSettings>
    updateActions: (
        repo: string,
        patch: ActionsPatch,
        current: ActionsState
    ) => Promise<void>
    updateSettings: (repo: string, patch: SettingsPatch) => Promise<void>
    visibility: (names: string[]) => Promise<RepoRef[]>
    vulnerabilityAlerts: (repo: string) => Promise<boolean>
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
