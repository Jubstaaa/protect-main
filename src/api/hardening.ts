import { RequestError } from '@octokit/request-error'

import type { SecurityFeature } from '../hardening.js'
import type { Client } from './client.js'
import type { Api } from './types.js'

const unavailableStatuses = new Set([403, 422])

export function hardeningApi(
    octokit: Client,
    owner: string
): Pick<
    Api,
    'actions' | 'enableSecurity' | 'updateActions' | 'vulnerabilityAlerts'
> {
    return {
        actions: async repo => {
            const permissions = await octokit.request(
                'GET /repos/{owner}/{repo}/actions/permissions',
                { owner, repo }
            )
            const workflow = await octokit.request(
                'GET /repos/{owner}/{repo}/actions/permissions/workflow',
                { owner, repo }
            )

            return {
                allowed_actions: permissions.data.allowed_actions,
                can_approve_pull_request_reviews:
                    workflow.data.can_approve_pull_request_reviews,
                default_workflow_permissions:
                    workflow.data.default_workflow_permissions,
                enabled: permissions.data.enabled,
                sha_pinning_required:
                    permissions.data.sha_pinning_required ?? false,
            }
        },
        enableSecurity: async (repo, features) => {
            const unavailable: SecurityFeature[] = []

            for (const feature of features) {
                try {
                    await enable(octokit, owner, repo, feature)
                } catch (error) {
                    if (
                        !(error instanceof RequestError) ||
                        !unavailableStatuses.has(error.status)
                    ) {
                        throw error
                    }

                    unavailable.push(feature)
                }
            }

            return unavailable
        },
        updateActions: async (repo, patch, current) => {
            if (
                patch.actions_enabled !== undefined ||
                patch.sha_pinning_required !== undefined
            ) {
                await octokit.request(
                    'PUT /repos/{owner}/{repo}/actions/permissions',
                    {
                        ...(current.allowed_actions && {
                            allowed_actions: current.allowed_actions,
                        }),
                        enabled: patch.actions_enabled ?? current.enabled,
                        owner,
                        repo,
                        sha_pinning_required:
                            patch.sha_pinning_required ??
                            current.sha_pinning_required,
                    }
                )
            }

            if (
                patch.default_workflow_permissions !== undefined ||
                patch.can_approve_pull_request_reviews !== undefined
            ) {
                await octokit.request(
                    'PUT /repos/{owner}/{repo}/actions/permissions/workflow',
                    {
                        can_approve_pull_request_reviews:
                            patch.can_approve_pull_request_reviews ??
                            current.can_approve_pull_request_reviews,
                        default_workflow_permissions:
                            patch.default_workflow_permissions ??
                            current.default_workflow_permissions,
                        owner,
                        repo,
                    }
                )
            }
        },
        vulnerabilityAlerts: async repo => {
            try {
                await octokit.repos.checkVulnerabilityAlerts({ owner, repo })

                return true
            } catch (error) {
                if (error instanceof RequestError && error.status === 404) {
                    return false
                }

                throw error
            }
        },
    }
}

async function enable(
    octokit: Client,
    owner: string,
    repo: string,
    feature: SecurityFeature
): Promise<void> {
    if (feature === 'vulnerability_alerts') {
        await octokit.repos.enableVulnerabilityAlerts({ owner, repo })

        return
    }

    await octokit.repos.update({
        owner,
        repo,
        security_and_analysis: { [feature]: { status: 'enabled' } },
    })
}
