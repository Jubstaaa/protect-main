import { parseArgs } from 'node:util'

import { createApi } from './api.js'
import { resolveOptions } from './options.js'
import { run } from './protect.js'
import { report } from './summary.js'

const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
        'all': { type: 'boolean' },
        'apply': { type: 'boolean' },
        'delete-merged-branches': { type: 'boolean' },
        'merge-methods': { type: 'string' },
        'min-topics': { type: 'string' },
        'no-actions-hardening': { type: 'boolean' },
        'no-allow-auto-merge': { type: 'boolean' },
        'no-allow-update-branch': { type: 'boolean' },
        'no-delete-branch-on-merge': { type: 'boolean' },
        'no-disable-discussions': { type: 'boolean' },
        'no-disable-projects': { type: 'boolean' },
        'no-disable-wiki': { type: 'boolean' },
        'no-fail-on-metadata': { type: 'boolean' },
        'no-metadata': { type: 'boolean' },
        'no-pull-request': { type: 'boolean' },
        'no-security-features': { type: 'boolean' },
        'owner': { type: 'string' },
        'release-app': { type: 'string' },
        'remove-rulesets': { type: 'string' },
        'required-checks': { type: 'string' },
        'ruleset-name': { type: 'string' },
        'skip-repos': { type: 'string' },
        'strict-checks': { type: 'boolean' },
    },
})

const token = process.env.GITHUB_TOKEN ?? ''

if (!token) {
    console.error('set GITHUB_TOKEN to a token with administration: write')
    process.exit(1)
}

const owner = values.owner ?? process.env.GITHUB_REPOSITORY_OWNER ?? ''

if (!owner) {
    console.error('pass --owner, or set GITHUB_REPOSITORY_OWNER')
    process.exit(1)
}

if (positionals.length === 0 && values.all !== true) {
    console.error(
        'usage: protect-main [--apply] [--required-checks <names>] [--strict-checks] [--skip-repos <names>] [--no-pull-request] [--delete-merged-branches] [--no-metadata] [--release-app <slug>] [--remove-rulesets <names>] --owner <account> (--all | <repo...>)'
    )
    process.exit(1)
}

const apply = values.apply === true
const results = await run(
    createApi(token, owner),
    resolveOptions({
        actionsHardening: values['no-actions-hardening'] !== true,
        allowAutoMerge: values['no-allow-auto-merge'] !== true,
        allowUpdateBranch: values['no-allow-update-branch'] !== true,
        apply,
        deleteBranchOnMerge: values['no-delete-branch-on-merge'] !== true,
        deleteMergedBranches: values['delete-merged-branches'] === true,
        disableDiscussions: values['no-disable-discussions'] !== true,
        disableProjects: values['no-disable-projects'] !== true,
        disableWiki: values['no-disable-wiki'] !== true,
        mergeMethods: values['merge-methods'] ?? '',
        minTopics: values['min-topics'] ?? '',
        name: values['ruleset-name'] ?? '',
        releaseApp: values['release-app'] ?? '',
        removeRulesets: values['remove-rulesets'] ?? '',
        repos: positionals.join(' '),
        requiredChecks: values['required-checks'] ?? 'check',
        requireMetadata: values['no-metadata'] !== true,
        requirePullRequest: values['no-pull-request'] !== true,
        securityFeatures: values['no-security-features'] !== true,
        skipRepos: values['skip-repos'] ?? '',
        strictChecks: values['strict-checks'] === true,
    })
)

for (const line of report(results, apply)) {
    console.log(line)
}

if (results.some(result => result.error !== undefined)) {
    process.exitCode = 1
}

if (
    values['no-fail-on-metadata'] !== true &&
    results.some(
        result => result.violations.length > 0 || result.missing.length > 0
    )
) {
    process.exitCode = 1
}
