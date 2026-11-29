# protect-main

Keep every repository in step with the account standard: a static branch ruleset, the merge settings, the repository features, the security features, the Actions permissions, the repository metadata and the stale branches.

Standards rot. You set them up once, then a repository is created and nobody remembers. This runs on a schedule and fixes them.

## Usage

```yaml
name: Protect main

on:
    schedule:
        - cron: '0 6 * * *'
    workflow_dispatch:

permissions: {}

jobs:
    protect:
        runs-on: ubuntu-latest
        steps:
            - id: app
              uses: actions/create-github-app-token@v3
              with:
                  app-id: ${{ vars.APP_ID }}
                  private-key: ${{ secrets.APP_PRIVATE_KEY }}
                  permission-administration: write
                  permission-pull-requests: read
                  permission-actions: read
            - uses: Jubstaaa/protect-main@v1
              with:
                  token: ${{ steps.app.outputs.token }}
                  apply: true
```

With no `repos`, it walks every repository it can reach — archived and forks
excluded, private included — so a repository created tomorrow is protected
without being named. Running as an App that means the installation's
repositories, and as a personal access token the ones the account owns.

### Inputs

| Input                    | Default                        |                                                                                                                                                                            |
| ------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `token`                  | —                              | a token with **administration: write** on the repositories. `GITHUB_TOKEN` cannot do this and reaches only its own repository                                              |
| `owner`                  | the running repository's owner | the account that owns the repositories                                                                                                                                     |
| `repos`                  | all                            | repository names, whitespace or comma separated                                                                                                                            |
| `apply`                  | `false`                        | write the ruleset; left false it only reports what it would do                                                                                                             |
| `require-pull-request`   | `true`                         | require a pull request on the default branch                                                                                                                               |
| `ruleset-name`           | `protect-main`                 | the ruleset it creates and keeps updated                                                                                                                                   |
| `required-checks`        | `check`                        | status checks every pull request must pass, comma separated, exact names; may be empty. See below                                                                          |
| `strict-checks`          | `false`                        | require the branch to be up to date before merging; with `true` every merge forces the next pull request to rebase                                                         |
| `skip-repos`             | none                           | repository names to leave out, whitespace or comma separated                                                                                                               |
| `delete-branch-on-merge` | `true`                         | turn on the repository setting that deletes a branch once its pull request merges; written only when `apply` is true                                                       |
| `merge-methods`          | `squash`                       | allowed merge methods, a comma list of `squash`, `merge` and `rebase`; written only when `apply` is true                                                                   |
| `disable-wiki`           | `true`                         | turn the wiki off, since the README is the only documentation; written only when `apply` is true                                                                           |
| `disable-projects`       | `true`                         | turn repository projects off; written only when `apply` is true                                                                                                            |
| `disable-discussions`    | `true`                         | turn discussions off; written only when `apply` is true                                                                                                                    |
| `allow-update-branch`    | `true`                         | turn on the Update branch button; written only when `apply` is true                                                                                                        |
| `allow-auto-merge`       | `true`                         | allow auto-merge; written only when `apply` is true                                                                                                                        |
| `security-features`      | `true`                         | enable Dependabot alerts, secret scanning and push protection; written only when `apply` is true                                                                           |
| `actions-hardening`      | `true`                         | require SHA pinning, read-only workflow token and no pull request approval by workflows; written only when `apply` is true                                                 |
| `require-metadata`       | `true`                         | report a description that is empty, lacks a final period, passes 120 characters or holds an emoji or an em or en dash, an empty homepage, or too few topics; never written |
| `min-topics`             | `3`                            | the fewest topics a repository needs when `require-metadata` is on                                                                                                         |
| `fail-on-metadata`       | `true`                         | fail the job, after every repository is processed, when there are metadata violations                                                                                      |
| `delete-merged-branches` | `false`                        | delete branches whose latest pull request is merged or closed; written only when `apply` is true                                                                           |

It writes the same report to the job summary, and fails the job if any repository errored. The `metadata-violations` output holds the number of metadata and `missing-required-check` violations.

### Repository settings

Besides the ruleset it checks each repository against the standard:

- `delete_branch_on_merge` is turned on;
- only the methods named in `merge-methods` stay allowed. When squash is allowed, the squash commit uses the pull request title and body, so the title becomes the commit message;
- `has_wiki`, `has_projects` and `has_discussions` are turned off, and `allow_update_branch` and `allow_auto_merge` are turned on, each by its own input. Issues are left as they are;
- with `apply` false these are only reported (`would update settings [...]`), with `apply` true they are written with one change to the repository.

### Security features

With `security-features` on, each repository gets Dependabot alerts (`vulnerability_alerts`), secret scanning (`secret_scanning`) and push protection (`secret_scanning_push_protection`). A private repository without GitHub Secret Protection cannot have the secret scanning features: when GitHub answers 403 or 422 for one, the run does not fail. It reports `<repo>: security feature unavailable: <feature>` once per repository and feature, and counts them in the summary but not in `metadata-violations`. Whether a feature is unavailable is only learned by writing, so a dry run reports a missing feature as `would update settings`.

### Actions permissions

With `actions-hardening` on, each repository keeps Actions enabled with `sha_pinning_required`, the workflow token at `default_workflow_permissions: read` and `can_approve_pull_request_reviews: false`. The `allowed_actions` policy is read and sent back unchanged.

Metadata is never written: a violation shows as a `metadata:` line in the report and summary, and fails the run once every repository has been processed.

### Stale branches

With `delete-merged-branches: true` and `apply: true`, a branch is deleted when its latest pull request is merged or closed, nothing newer is open, and the branch still points at that pull request's last commit. The default branch, protected branches and branches with an open pull request are never deleted. A branch with commits that never reached a pull request, or that moved on after it, is kept and reported as `unmerged branch: <name> (<n> ahead)`. A branch with no pull request and nothing ahead of the default branch is left alone. Without `apply` it only reports `would delete branch: <name>`.

### The token

Rulesets are an administration-scope write, and `GITHUB_TOKEN` has neither that scope nor any reach outside its own repository. Use a **GitHub App** rather than a personal access token: a fine-grained token
cannot gain an expiry once created, so it lives for ever, while an App mints one
that lasts an hour and is revoked when the job ends.

Install the App on the repositories you want covered — or on all of them, so new
ones are included — with these repository permissions:

| Permission                                 | Why                                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| **Administration: Read and write**         | the ruleset, the repository settings, Dependabot alerts and the Actions permissions                                         |
| **Pull requests: Read**                    | finding the latest pull request heads                                                                                       |
| **Actions: Read**                          | reading the jobs that verify the checks                                                                                     |
| **Secret scanning alerts: Read and write** | enabling secret scanning and push protection; without it a 403 is reported as `security feature unavailable`, not a failure |

Granting only Administration works on public repositories, because their pull
requests are readable by anyone, and returns 403 on every private one.

A personal access token with the same three permissions still works; it just
never expires.

Nothing else is needed; the token is the only credential, and it never leaves the runner.

### From the command line

```sh
GITHUB_TOKEN=<token> npx github:Jubstaaa/protect-main --owner <account> --all
GITHUB_TOKEN=<token> npx github:Jubstaaa/protect-main --owner <account> --apply my-repo other-repo
```

Dry run unless you pass `--apply`. `--no-pull-request`, `--owner`, `--ruleset-name`, `--required-checks`, `--strict-checks`, `--skip-repos`, `--merge-methods`, `--min-topics` and `--delete-merged-branches` match the action's inputs; `--no-delete-branch-on-merge`, `--no-disable-wiki`, `--no-disable-projects`, `--no-disable-discussions`, `--no-allow-update-branch`, `--no-allow-auto-merge`, `--no-security-features`, `--no-actions-hardening`, `--no-metadata` and `--no-fail-on-metadata` turn the matching input off.

## What it writes

Repository settings, security features, Actions permissions and branch deletions are described above. A ruleset named `protect-main` on each repository's default branch:

- the branch cannot be deleted;
- the branch cannot be force-pushed;
- changes land through a pull request — **no approval is required**, so you can still merge your own work, but nothing reaches the default branch unreviewed by CI;
- every check named in `required-checks` has to pass, and with `strict-checks` the branch has to be up to date.

Set `require-pull-request: false` if you push to the default branch directly.

## The required checks are a standard, not a discovery

`required-checks` is the same list for every repository, `check` by default. Nothing is read from workflow files or from recent pull requests, so a job that only runs for one bot can never become required.

A ruleset that requires a name nobody reports blocks every pull request in that repository, permanently. So before writing a repository's ruleset it looks for a job named exactly each required name (read through the Actions API, skipped jobs ignored) on the default branch's head, the latest open pull request's head or the latest merged pull request's head. If one is missing, that repository's ruleset is **not written**, whatever its current state, and the run reports `<repo>: missing-required-check: <name>`. The `metadata-violations` output counts it and `fail-on-metadata` fails the run, so a repository that has not migrated is neither locked nor forgotten. Names are matched exactly, so a job from a reusable workflow has to be listed as it is reported, for example `check / gate`.

With an empty `required-checks` no check is verified or required.

`strict-checks` is off by default: requiring the branch to be up to date makes every merge force the next pull request to rebase.

## Private repositories are never named

The report names public repositories and only **counts** private ones, findings included, so no private repository or branch name is published:

```
acw-istanbul: updated [check, email-relay, image]
configs: updated [check]
9 private repositories: updated
2 private repositories: created
1 private repository: metadata violations
```

That holds in the log, in the job summary and in the `report` output, and a
private repository's name is stripped out of its own error message too. A
scheduled run in a public repository would otherwise publish the names of every
private repository you own, to anyone who opens the run.

Being careful about this does not make the workflow's own repository a safe
place for anything else, so keep the token in a secret and the workflow minimal.

## Releasing

release-please cuts the release from the conventional commits on `main`, and a
second job moves the `v1` tag onto it, so `@v1` keeps pointing at the newest
release. The release pull request is opened with a token minted from a GitHub App
rather than `GITHUB_TOKEN`, because a pull request opened with the built-in token
does not start workflows, and its required checks would never report.

## License

MIT
