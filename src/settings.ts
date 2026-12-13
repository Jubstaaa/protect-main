export interface Features {
    allowAutoMerge: boolean
    allowUpdateBranch: boolean
    disableDiscussions: boolean
    disableProjects: boolean
    disableWiki: boolean
}

export type MergeMethod = 'merge' | 'rebase' | 'squash'

export interface RepoSettings {
    allow_auto_merge: boolean
    allow_merge_commit: boolean
    allow_rebase_merge: boolean
    allow_squash_merge: boolean
    allow_update_branch: boolean
    default_branch: string
    delete_branch_on_merge: boolean
    description: string
    has_discussions: boolean
    has_projects: boolean
    has_wiki: boolean
    homepage: string
    secret_scanning: boolean
    secret_scanning_push_protection: boolean
    squash_merge_commit_message: string
    squash_merge_commit_title: string
    topics: string[]
}

export interface SettingsPatch {
    allow_auto_merge?: boolean
    allow_merge_commit?: boolean
    allow_rebase_merge?: boolean
    allow_squash_merge?: boolean
    allow_update_branch?: boolean
    delete_branch_on_merge?: true
    has_discussions?: boolean
    has_projects?: boolean
    has_wiki?: boolean
    squash_merge_commit_message?: 'PR_BODY'
    squash_merge_commit_title?: 'PR_TITLE'
}

export interface Standard extends Features {
    actionsHardening: boolean
    deleteBranchOnMerge: boolean
    mergeMethods: MergeMethod[]
    minTopics: number
    requireMetadata: boolean
    securityFeatures: boolean
}

const featureRules = [
    { enforce: 'disableWiki', key: 'has_wiki', wanted: false },
    { enforce: 'disableProjects', key: 'has_projects', wanted: false },
    { enforce: 'disableDiscussions', key: 'has_discussions', wanted: false },
    { enforce: 'allowUpdateBranch', key: 'allow_update_branch', wanted: true },
    { enforce: 'allowAutoMerge', key: 'allow_auto_merge', wanted: true },
] as const

const methods: MergeMethod[] = ['squash', 'merge', 'rebase']
const maxDescription = 120

export function metadataViolations(
    settings: RepoSettings,
    minTopics: number
): string[] {
    const violations: string[] = []
    const description = settings.description.trim()

    if (description === '') {
        violations.push('description is empty')
    } else {
        if (!description.endsWith('.')) {
            violations.push('description does not end with a period')
        }

        if (description.length > maxDescription) {
            violations.push(
                `description is ${String(description.length)} characters, over ${String(maxDescription)}`
            )
        }

        if (/\p{Extended_Pictographic}/u.test(description)) {
            violations.push('description contains an emoji')
        }

        if (/[–—]/.test(description)) {
            violations.push('description contains an em or en dash')
        }
    }

    if (settings.homepage.trim() === '') {
        violations.push('homepage is empty')
    }

    if (settings.topics.length < minTopics) {
        violations.push(
            `${String(settings.topics.length)} topics, fewer than ${String(minTopics)}`
        )
    }

    return violations
}

export function parseMergeMethods(value: string): MergeMethod[] {
    const names = value.split(/[\s,]+/).filter(Boolean)
    const chosen = new Set<MergeMethod>()

    for (const name of names.length > 0 ? names : ['squash']) {
        const method = methods.find(known => known === name)

        if (method === undefined) {
            throw new Error(
                `merge-methods must name squash, merge or rebase, got "${name}"`
            )
        }

        chosen.add(method)
    }

    return methods.filter(method => chosen.has(method))
}

export function settingsPatch(
    current: RepoSettings,
    standard: Features & Pick<Standard, 'deleteBranchOnMerge' | 'mergeMethods'>
): SettingsPatch {
    const squash = standard.mergeMethods.includes('squash')
    const patch: SettingsPatch = {}

    if (standard.deleteBranchOnMerge && !current.delete_branch_on_merge) {
        patch.delete_branch_on_merge = true
    }

    const wanted = {
        allow_merge_commit: standard.mergeMethods.includes('merge'),
        allow_rebase_merge: standard.mergeMethods.includes('rebase'),
        allow_squash_merge: squash,
    }

    if (current.allow_merge_commit !== wanted.allow_merge_commit) {
        patch.allow_merge_commit = wanted.allow_merge_commit
    }

    if (current.allow_rebase_merge !== wanted.allow_rebase_merge) {
        patch.allow_rebase_merge = wanted.allow_rebase_merge
    }

    if (current.allow_squash_merge !== wanted.allow_squash_merge) {
        patch.allow_squash_merge = wanted.allow_squash_merge
    }

    Object.assign(patch, featurePatch(current, standard))

    if (squash && current.squash_merge_commit_title !== 'PR_TITLE') {
        patch.squash_merge_commit_title = 'PR_TITLE'
    }

    if (squash && current.squash_merge_commit_message !== 'PR_BODY') {
        patch.squash_merge_commit_message = 'PR_BODY'
    }

    return patch
}

function featurePatch(
    current: RepoSettings,
    standard: Features
): Partial<Record<(typeof featureRules)[number]['key'], boolean>> {
    const patch: Partial<
        Record<(typeof featureRules)[number]['key'], boolean>
    > = {}

    for (const { enforce, key, wanted } of featureRules) {
        if (standard[enforce] && current[key] !== wanted) {
            patch[key] = wanted
        }
    }

    return patch
}
