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
        'no-delete-branch-on-merge': { type: 'boolean' },
        'no-fail-on-metadata': { type: 'boolean' },
        'no-metadata': { type: 'boolean' },
        'no-pull-request': { type: 'boolean' },
        'owner': { type: 'string' },
        'ruleset-name': { type: 'string' },
        'sample-pulls': { type: 'string' },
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
        'usage: protect-main [--apply] [--no-pull-request] [--delete-merged-branches] [--no-metadata] --owner <account> (--all | <repo...>)'
    )
    process.exit(1)
}

const apply = values.apply === true
const results = await run(
    createApi(token, owner),
    resolveOptions({
        apply,
        deleteBranchOnMerge: values['no-delete-branch-on-merge'] !== true,
        deleteMergedBranches: values['delete-merged-branches'] === true,
        mergeMethods: values['merge-methods'] ?? '',
        minTopics: values['min-topics'] ?? '',
        name: values['ruleset-name'] ?? '',
        repos: positionals.join(' '),
        requireMetadata: values['no-metadata'] !== true,
        requirePullRequest: values['no-pull-request'] !== true,
        samplePulls: values['sample-pulls'] ?? '',
    })
)

for (const line of report(results, apply)) console.log(line)
if (results.some(result => result.error !== undefined)) process.exitCode = 1
if (
    values['no-fail-on-metadata'] !== true &&
    results.some(result => result.violations.length > 0)
) {
    process.exitCode = 1
}
