import type { Api } from './api/types.js'

import { branchesApi } from './api/branches.js'
import { createClient } from './api/client.js'
import { hardeningApi } from './api/hardening.js'
import { pullsApi } from './api/pulls.js'
import { reposApi } from './api/repos.js'
import { rulesetsApi } from './api/rulesets.js'

export type { Api, Branch, BranchPull } from './api/types.js'

export function createApi(token: string, owner: string): Api {
    const octokit = createClient(token)

    return {
        ...branchesApi(octokit, owner),
        ...hardeningApi(octokit, owner),
        ...pullsApi(octokit, owner),
        ...reposApi(octokit, owner),
        ...rulesetsApi(octokit, owner),
    }
}
