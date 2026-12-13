import { describe, expect, test } from 'vitest'

import type { Result } from '../src/protect.js'

import { format, report, summary } from '../src/summary.js'

function result(over: Partial<Result> = {}): Result {
    return {
        action: 'update',
        branches: [],
        checks: ['check'],
        missing: [],
        private: false,
        repo: 'app',
        settings: [],
        unavailable: [],
        removed: [],
        unmerged: [],
        violations: [],
        ...over,
    }
}

describe('format', () => {
    test('a dry run says what it would do', () => {
        expect(format(result({ action: 'create' }), false)).toBe(
            'app: would create [check]'
        )
    })

    test('an applied run says what it did', () => {
        expect(format(result(), true)).toBe('app: updated [check]')
    })

    test('a repository with nothing to require says so', () => {
        expect(format(result({ checks: [] }), true)).toBe(
            'app: updated [no required checks]'
        )
    })

    test('an unchanged ruleset says so and a missing check is named', () => {
        const unchanged = result({ action: 'unchanged', missing: ['check'] })

        expect(format(unchanged, true)).toBe('app: ruleset unchanged [check]')
        expect(report([unchanged], true)).toEqual([
            'app: ruleset unchanged [check]',
            'app: missing-required-check: check',
        ])
    })

    test('a removed ruleset is reported on its own line', () => {
        expect(report([result({ removed: ['old'] })], true)).toEqual([
            'app: updated [check]',
            'app: removed ruleset: old',
        ])
    })

    test('a tag ruleset change is reported on its own line', () => {
        expect(report([result({ tags: 'create' })], false)).toEqual([
            'app: would update [check]',
            'app: tag ruleset would create',
        ])
        expect(report([result({ tags: 'unchanged' })], true)).toEqual([
            'app: updated [check]',
        ])
    })

    test('private repositories with an unchanged ruleset are only counted', () => {
        const unchanged = result({
            action: 'unchanged',
            missing: ['check'],
            private: true,
        })

        expect(report([unchanged], true)).toEqual([
            '1 private repository: ruleset unchanged',
            '1 private repository: missing-required-check violations',
        ])
    })

    test('an error row lists the changes that were already applied', () => {
        expect(
            format(
                result({
                    action: 'error',
                    applied: ['ruleset'],
                    error: 'denied',
                }),
                true
            )
        ).toBe('app: denied (already applied: ruleset)')
    })

    test('an error replaces the report for that repository', () => {
        expect(format(result({ error: 'denied' }), true)).toBe('app: denied')
    })

    test('a private repository is never named', () => {
        expect(format(result({ private: true }), true)).toBe(
            'a private repository: updated [check]'
        )
    })

    test('a private name is stripped out of its own error', () => {
        expect(
            format(
                result({
                    error: 'GET /repos/me/app/rulesets -> 403',
                    private: true,
                    repo: 'app',
                }),
                true
            )
        ).toBe('a private repository: GET /repos/me/<redacted>/rulesets -> 403')
    })
})

describe('report', () => {
    test('names public repositories and only counts private ones', () => {
        expect(
            report(
                [
                    result({ repo: 'public-one' }),
                    result({ private: true, repo: 'secret-one' }),
                    result({ private: true, repo: 'secret-two' }),
                    result({
                        action: 'create',
                        private: true,
                        repo: 'secret-three',
                    }),
                ],
                true
            )
        ).toEqual([
            'public-one: updated [check]',
            '1 private repository: created',
            '2 private repositories: updated',
        ])
    })

    test('private failures are counted by message, not by name', () => {
        expect(
            report(
                [
                    result({
                        error: 'denied',
                        private: true,
                        repo: 'secret-one',
                    }),
                    result({
                        error: 'denied',
                        private: true,
                        repo: 'secret-two',
                    }),
                ],
                true
            )
        ).toEqual(['2 private repositories: denied'])
    })

    test('no private repository name reaches the output', () => {
        const lines = report(
            [result({ private: true, repo: 'top-secret' })],
            true
        ).join('\n')

        expect(lines).not.toContain('top-secret')
    })
})

describe('report findings', () => {
    test('each finding is its own line after the unchanged repository line', () => {
        expect(
            report(
                [
                    result({
                        branches: ['old'],
                        settings: ['allow_merge_commit'],
                        unmerged: ['wip (2 ahead)'],
                        violations: ['homepage is empty'],
                    }),
                ],
                true
            )
        ).toEqual([
            'app: updated [check]',
            'app: updated settings [allow_merge_commit]',
            'app: metadata: homepage is empty',
            'app: deleted branch: old',
            'app: unmerged branch: wip (2 ahead)',
        ])
    })

    test('a dry run says would', () => {
        expect(
            report(
                [
                    result({
                        branches: ['old'],
                        settings: ['allow_merge_commit'],
                    }),
                ],
                false
            )
        ).toEqual([
            'app: would update [check]',
            'app: would update settings [allow_merge_commit]',
            'app: would delete branch: old',
        ])
    })

    test('private findings are counted and never name a repository or branch', () => {
        const lines = report(
            [
                result({
                    branches: ['secret-branch'],
                    private: true,
                    repo: 'top-secret',
                    unmerged: ['secret-wip (1 ahead)'],
                    violations: ['homepage is empty'],
                }),
            ],
            true
        )

        expect(lines).toContain('1 private repository: metadata violations')
        expect(lines).toContain('1 private repository: merged branches deleted')
        expect(lines.join('\n')).not.toMatch(/secret|top-secret/)
    })
})

describe('summary', () => {
    test('is a heading and one bullet per line', () => {
        expect(
            summary(
                [
                    result({ action: 'create', repo: 'one' }),
                    result({ checks: [], repo: 'two' }),
                ],
                true
            )
        ).toBe(
            '## Repository standard\n\n- one: created [check]\n- two: updated [no required checks]\n'
        )
    })

    test('says when it was a dry run', () => {
        expect(summary([], false)).toContain('(dry run)')
    })
})

describe('unavailable security features', () => {
    test('a public repository gets one warning line per feature', () => {
        const lines = report(
            [result({ unavailable: ['secret_scanning'] })],
            true
        )

        expect(lines).toContain('app: unavailable: secret_scanning')
    })

    test('private repositories are only counted', () => {
        const lines = report(
            [result({ private: true, unavailable: ['secret_scanning'] })],
            true
        )

        expect(lines).toContain('1 private repository: features unavailable')
        expect(lines.join('\n')).not.toContain('app')
    })
})
