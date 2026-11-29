export interface Ruleset {
    id: number
    name: string
}

export interface RulesetBody {
    conditions: { ref_name: { exclude: string[]; include: string[] } }
    enforcement: string
    name: string
    rules: unknown[]
    target: string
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
            parameters: {
                dismiss_stale_reviews_on_push: false,
                require_code_owner_review: false,
                require_last_push_approval: false,
                required_approving_review_count: 0,
                required_review_thread_resolution: false,
            },
            type: 'pull_request',
        })
    }

    if (checks.length > 0) {
        rules.push({
            parameters: {
                required_status_checks: checks.map(context => ({ context })),
                strict_required_status_checks_policy: strictChecks,
            },
            type: 'required_status_checks',
        })
    }

    return {
        conditions: { ref_name: { exclude: [], include: ['~DEFAULT_BRANCH'] } },
        enforcement: 'active',
        name,
        rules,
        target: 'branch',
    }
}

export function missingChecks(
    required: string[],
    reported: Set<string>
): string[] {
    return required.filter(name => !reported.has(name))
}
