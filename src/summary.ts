import type { Result } from './protect.js'

export function format(result: Result, apply: boolean): string {
    const name = result.private ? 'a private repository' : result.repo

    if (result.error !== undefined) {
        return `${name}: ${redact(failureOf(result), result)}`
    }

    return `${name}: ${verb(result.action, apply)} [${checksOf(result)}]`
}

export function report(results: Result[], apply: boolean): string[] {
    const lines = results.flatMap(result =>
        result.private ? [] : [format(result, apply), ...details(result, apply)]
    )
    const hidden = results.filter(result => result.private)

    for (const action of ['create', 'update', 'unchanged'] as const) {
        const count = hidden.filter(
            result => result.error === undefined && result.action === action
        ).length

        if (count > 0) {
            lines.push(`${plural(count)}: ${verb(action, apply)}`)
        }
    }

    lines.push(...hiddenFindings(hidden, apply))

    const failures = new Map<string, number>()

    for (const result of hidden) {
        if (result.error === undefined) {
            continue
        }

        const message = redact(failureOf(result), result)

        failures.set(message, (failures.get(message) ?? 0) + 1)
    }

    for (const [message, count] of failures) {
        lines.push(`${plural(count)}: ${message}`)
    }

    return lines
}

export function summary(results: Result[], apply: boolean): string {
    const heading = apply
        ? 'Repository standard'
        : 'Repository standard (dry run)'
    const lines = report(results, apply).map(line => `- ${line}`)

    return `## ${heading}\n\n${lines.join('\n')}\n`
}

function checksOf(result: Result): string {
    return result.checks.join(', ') || 'no required checks'
}

function details(result: Result, apply: boolean): string[] {
    if (result.error !== undefined) {
        return []
    }

    const lines: string[] = []

    if (result.tags !== undefined && result.tags !== 'unchanged') {
        lines.push(`${result.repo}: tag ruleset ${verb(result.tags, apply)}`)
    }

    if (result.settings.length > 0) {
        lines.push(
            `${result.repo}: ${apply ? 'updated' : 'would update'} settings [${result.settings.join(', ')}]`
        )
    }

    for (const name of result.missing) {
        lines.push(`${result.repo}: missing-required-check: ${name}`)
    }

    for (const feature of result.unavailable) {
        lines.push(`${result.repo}: unavailable: ${feature}`)
    }

    for (const violation of result.violations) {
        lines.push(`${result.repo}: metadata: ${violation}`)
    }

    for (const branch of result.branches) {
        lines.push(
            `${result.repo}: ${apply ? 'deleted' : 'would delete'} branch: ${branch}`
        )
    }

    for (const name of result.removed) {
        lines.push(
            `${result.repo}: ${apply ? 'removed' : 'would remove'} ruleset: ${name}`
        )
    }

    for (const branch of result.unmerged) {
        lines.push(`${result.repo}: unmerged branch: ${branch}`)
    }

    return lines
}

function failureOf(result: Result): string {
    const applied = result.applied ?? []
    const error = result.error ?? ''

    return applied.length > 0
        ? `${error} (already applied: ${applied.join(', ')})`
        : error
}

function hiddenFindings(hidden: Result[], apply: boolean): string[] {
    const quiet = hidden.filter(result => result.error === undefined)
    const findings: [Result[], string][] = [
        [
            quiet.filter(result => result.settings.length > 0),
            apply ? 'settings updated' : 'settings would be updated',
        ],
        [
            quiet.filter(result => result.unavailable.length > 0),
            'features unavailable',
        ],
        [
            quiet.filter(result => result.violations.length > 0),
            'metadata violations',
        ],
        [
            quiet.filter(result => result.missing.length > 0),
            'missing-required-check violations',
        ],
        [
            quiet.filter(result => result.branches.length > 0),
            apply
                ? 'merged branches deleted'
                : 'merged branches would be deleted',
        ],
        [
            quiet.filter(result => result.removed.length > 0),
            apply ? 'rulesets removed' : 'rulesets would be removed',
        ],
        [
            quiet.filter(result => result.unmerged.length > 0),
            'unmerged branches',
        ],
    ]

    return findings
        .filter(([matching]) => matching.length > 0)
        .map(([matching, text]) => `${plural(matching.length)}: ${text}`)
}

function plural(count: number): string {
    return `${String(count)} private ${count === 1 ? 'repository' : 'repositories'}`
}

function redact(message: string, result: Result): string {
    if (!result.private) {
        return message
    }

    return message.replaceAll(result.repo, '<redacted>')
}

function verb(action: Result['action'], apply: boolean): string {
    if (action === 'error') {
        return 'failed'
    }

    if (action === 'unchanged') {
        return 'ruleset unchanged'
    }

    if (!apply) {
        return `would ${action}`
    }

    return action === 'create' ? 'created' : 'updated'
}
