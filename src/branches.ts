import type { Api } from './api.js'

export interface Cleanup {
    removed: string[]
    unmerged: string[]
}

export async function cleanBranches(
    api: Api,
    repo: string,
    defaultBranch: string,
    apply: boolean
): Promise<Cleanup> {
    const cleanup: Cleanup = { removed: [], unmerged: [] }

    for (const branch of await api.branches(repo)) {
        if (branch.name === defaultBranch || branch.protected) {
            continue
        }

        const pulls = await api.branchPulls(repo, branch.name)

        if (pulls.some(pull => pull.open)) {
            continue
        }

        const latest = pulls[0]
        let removable = latest?.headSha === branch.sha

        if (!removable) {
            const ahead = await api.ahead(repo, defaultBranch, branch.name)

            if (ahead > 0) {
                cleanup.unmerged.push(`${branch.name} (${String(ahead)} ahead)`)
            }

            removable = ahead === 0 && latest !== undefined
        }

        if (!removable) {
            continue
        }

        if (apply) {
            await api.deleteBranch(repo, branch.name)
        }

        cleanup.removed.push(branch.name)
    }

    return cleanup
}
