import type { RepoSettings } from './settings.js'

export interface ActionsPatch {
    actions_enabled?: true
    can_approve_pull_request_reviews?: false
    default_workflow_permissions?: 'read'
    sha_pinning_required?: true
}

export interface ActionsState {
    allowed_actions: 'all' | 'local_only' | 'selected' | undefined
    can_approve_pull_request_reviews: boolean
    default_workflow_permissions: 'read' | 'write'
    enabled: boolean
    sha_pinning_required: boolean
}

export type SecurityFeature =
    | 'secret_scanning'
    | 'secret_scanning_push_protection'
    | 'vulnerability_alerts'

export function actionsPatch(current: ActionsState): ActionsPatch {
    const patch: ActionsPatch = {}

    if (!current.enabled) {
        patch.actions_enabled = true
    }

    if (!current.sha_pinning_required) {
        patch.sha_pinning_required = true
    }

    if (current.default_workflow_permissions !== 'read') {
        patch.default_workflow_permissions = 'read'
    }

    if (current.can_approve_pull_request_reviews) {
        patch.can_approve_pull_request_reviews = false
    }

    return patch
}

export function securityDrift(
    current: Pick<
        RepoSettings,
        'secret_scanning' | 'secret_scanning_push_protection'
    >,
    vulnerabilityAlerts: boolean
): SecurityFeature[] {
    const drift: SecurityFeature[] = []

    if (!vulnerabilityAlerts) {
        drift.push('vulnerability_alerts')
    }

    if (!current.secret_scanning) {
        drift.push('secret_scanning')
    }

    if (!current.secret_scanning_push_protection) {
        drift.push('secret_scanning_push_protection')
    }

    return drift
}
