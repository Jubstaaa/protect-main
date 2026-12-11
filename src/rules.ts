export interface Ruleset {
    id: number
    name: string
}

export interface RulesetBody {
    bypass_actors?: BypassActor[]
    conditions: { ref_name: { exclude: string[]; include: string[] } }
    enforcement: string
    name: string
    rules: unknown[]
    target: string
}

interface BypassActor {
    actor_id: number
    actor_type: 'Integration'
    bypass_mode: 'always'
}

export function buildRuleset({
    checks,
    name,
    requirePullRequest,
    strictChecks,
}: {
    checks: string[]
    name: string
    requirePullRequest: boolean
    strictChecks: boolean
}): RulesetBody {
    const rules: unknown[] = [
        { type: 'deletion' },
        { type: 'non_fast_forward' },
    ]

    if (requirePullRequest) {
        rules.push({
            // Every parameter GitHub stores is listed, with its default where
            // the standard has no opinion, so matches() can compare exactly.
            parameters: {
                allowed_merge_methods: ['merge', 'squash', 'rebase'],
                dismiss_stale_reviews_on_push: false,
                require_code_owner_review: false,
                require_extra_approval_for_unattributed_changes: true,
                require_last_push_approval: false,
                required_approving_review_count: 0,
                required_review_thread_resolution: false,
                required_reviewers: [],
            },
            type: 'pull_request',
        })
    }

    if (checks.length > 0) {
        rules.push({
            parameters: {
                do_not_enforce_on_create: false,
                required_status_checks: checks.map(context => ({ context })),
                strict_required_status_checks_policy: strictChecks,
            },
            type: 'required_status_checks',
        })
    }

    return {
        bypass_actors: [],
        conditions: { ref_name: { exclude: [], include: ['~DEFAULT_BRANCH'] } },
        enforcement: 'active',
        name,
        rules,
        target: 'branch',
    }
}

/**
 * Tags cannot be deleted or moved, except by the release App, which moves the
 * major tag (v1) onto each release.
 */
export function buildTagRuleset({
    appId,
    name,
}: {
    appId: number
    name: string
}): RulesetBody {
    return {
        bypass_actors: [
            {
                actor_id: appId,
                actor_type: 'Integration',
                bypass_mode: 'always',
            },
        ],
        conditions: { ref_name: { exclude: [], include: ['~ALL'] } },
        enforcement: 'active',
        name,
        rules: [{ type: 'deletion' }, { type: 'update' }],
        target: 'tag',
    }
}

/**
 * Whether the ruleset GitHub holds already has every value of the wanted body.
 * GitHub adds top-level fields (id, links, timestamps), so the body is a subset
 * match; rule parameters are compared exactly, because an extra one there can
 * weaken the rule (do_not_enforce_on_create, a bypass mode). A rule or bypass
 * actor GitHub has and the body lacks is drift.
 */
export function matches(
    current: unknown,
    wanted: unknown,
    exact = false
): boolean {
    if (Array.isArray(wanted)) {
        return (
            Array.isArray(current) &&
            current.length === wanted.length &&
            wanted.every(item =>
                current.some(have => matches(have, item, exact))
            )
        )
    }
    if (typeof wanted === 'object' && wanted !== null) {
        if (typeof current !== 'object' || current === null) return false
        const have = current as Record<string, unknown>
        if (exact && Object.keys(have).length !== Object.keys(wanted).length) {
            return false
        }
        return Object.entries(wanted).every(([key, value]) =>
            matches(have[key], value, exact || key === 'parameters')
        )
    }
    return current === wanted
}

export function missingChecks(
    required: string[],
    reported: Set<string>
): string[] {
    return required.filter(name => !reported.has(name))
}
