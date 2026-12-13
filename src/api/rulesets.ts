import type { Ruleset, RulesetBody } from '../rules.js'
import type { Client } from './client.js'
import type { Api } from './types.js'

export function rulesetsApi(
    octokit: Client,
    owner: string
): Pick<Api, 'appId' | 'deleteRuleset' | 'ruleset' | 'rulesets' | 'write'> {
    return {
        appId: async slug => {
            const { data } = await octokit.request('GET /apps/{app_slug}', {
                app_slug: slug,
            })

            if (!data) {
                throw new Error(`GitHub App ${slug} not found`)
            }

            return data.id
        },
        deleteRuleset: async (repo, id) => {
            await octokit.request(
                'DELETE /repos/{owner}/{repo}/rulesets/{ruleset_id}',
                { owner, repo, ruleset_id: id }
            )
        },
        ruleset: async (repo, id) => {
            const response = await octokit.request(
                'GET /repos/{owner}/{repo}/rulesets/{ruleset_id}',
                { owner, repo, ruleset_id: id }
            )
            const body: unknown = response.data

            return body as RulesetBody
        },
        rulesets: async repo => {
            const rulesets: unknown = await octokit.paginate(
                'GET /repos/{owner}/{repo}/rulesets',
                { owner, per_page: 100, repo }
            )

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
