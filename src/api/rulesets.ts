import type { Ruleset } from '../rules.js'
import type { Client } from './client.js'
import type { Api } from './types.js'

export function rulesetsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'ruleset' | 'rulesets' | 'write'> {
    return {
        ruleset: async (repo, id) => {
            const response = await octokit.request(
                'GET /repos/{owner}/{repo}/rulesets/{id}',
                { id, owner, repo }
            )

            const ruleset: unknown = response.data

            return ruleset as Ruleset
        },
        rulesets: async repo => {
            const response = await octokit.request(
                'GET /repos/{owner}/{repo}/rulesets',
                { owner, repo }
            )
            const rulesets: unknown = response.data

            return rulesets as Ruleset[]
        },
        write: async (repo, body, id) => {
            await octokit.request(
                id === undefined
                    ? 'POST /repos/{owner}/{repo}/rulesets'
                    : 'PUT /repos/{owner}/{repo}/rulesets/{id}',
                { ...body, id, owner, repo } as never
            )
        },
    }
}
