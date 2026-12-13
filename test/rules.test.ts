import { describe, expect, test } from 'vitest'

import { buildRuleset, missingChecks } from '../src/rules.js'

describe('buildRuleset', () => {
    test('deletion and non-fast-forward are always there', () => {
        const ruleset = buildRuleset({
            checks: [],
            name: 'protect-main',
            requirePullRequest: false,
            strictChecks: false,
        })

        expect(
            ruleset.rules.map(rule => (rule as { type: string }).type)
        ).toEqual(['deletion', 'non_fast_forward'])
        expect(ruleset.conditions.ref_name.include).toEqual(['~DEFAULT_BRANCH'])
    })

    test('a pull request is required without requiring an approval', () => {
        const ruleset = buildRuleset({
            checks: [],
            name: 'protect-main',
            requirePullRequest: true,
            strictChecks: false,
        })
        const rule = ruleset.rules.find(
            entry => (entry as { type: string }).type === 'pull_request'
        ) as { parameters: { required_approving_review_count: number } }

        expect(rule.parameters.required_approving_review_count).toBe(0)
    })

    test('required checks become required and strict follows the option', () => {
        const ruleset = buildRuleset({
            checks: ['check', 'image'],
            name: 'protect-main',
            requirePullRequest: false,
            strictChecks: false,
        })
        const rule = ruleset.rules.find(
            entry =>
                (entry as { type: string }).type === 'required_status_checks'
        ) as {
            parameters: {
                required_status_checks: { context: string }[]
                strict_required_status_checks_policy: boolean
            }
        }

        expect(rule.parameters.required_status_checks).toEqual([
            { context: 'check' },
            { context: 'image' },
        ])
        expect(rule.parameters.strict_required_status_checks_policy).toBe(false)
    })

    test('strict checks require the branch to be up to date', () => {
        const ruleset = buildRuleset({
            checks: ['check'],
            name: 'protect-main',
            requirePullRequest: false,
            strictChecks: true,
        })

        expect(JSON.stringify(ruleset.rules)).toContain(
            '"strict_required_status_checks_policy":true'
        )
    })

    test('no required checks means no status check rule', () => {
        const ruleset = buildRuleset({
            checks: [],
            name: 'protect-main',
            requirePullRequest: true,
            strictChecks: true,
        })

        expect(JSON.stringify(ruleset.rules)).not.toContain(
            'required_status_checks'
        )
    })
})

describe('missingChecks', () => {
    test('names a required check nobody reported', () => {
        expect(
            missingChecks(['check', 'image'], new Set(['check', 'auto-merge']))
        ).toEqual(['image'])
    })

    test('matches exact names only', () => {
        expect(missingChecks(['check'], new Set(['check / gate']))).toEqual([
            'check',
        ])
    })

    test('nothing required is never missing', () => {
        expect(missingChecks([], new Set())).toEqual([])
    })
})
