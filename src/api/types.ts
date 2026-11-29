import type { Ruleset, RulesetBody } from '../rules.js'
import type { RepoSettings, SettingsPatch } from '../settings.js'

export interface Api {
    ahead: (repo: string, base: string, head: string) => Promise<number>
    branches: (repo: string) => Promise<Branch[]>
    branchHeads: (repo: string, branch: string) => Promise<string[]>
    branchPulls: (repo: string, branch: string) => Promise<BranchPull[]>
    checkRuns: (repo: string, sha: string) => Promise<string[]>
    deleteBranch: (repo: string, branch: string) => Promise<void>
    latestPullHeads: (repo: string) => Promise<string[]>
    ownRepos: () => Promise<RepoRef[]>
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
