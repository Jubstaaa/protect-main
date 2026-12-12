# protect-main

Keeps every repository in step with the account standard: a static branch ruleset, merge settings, repository features, security features, Actions permissions, metadata and stale branches.

Standards rot: a repository is created and nobody remembers. This runs on a schedule and fixes them.

## Architecture

```mermaid
flowchart LR
    schedule[Daily schedule] --> app[GitHub App token, 1 hour]
    app --> action[protect-main]
    action --> repos[Every reachable repository]
    repos --> verify{Required check job seen?}
    verify -->|yes| ruleset[Ruleset with required checks]
    verify -->|no| report[Ruleset without them, missing-required-check]
    repos --> tags[Tag ruleset, release App bypass]
    repos --> settings[Settings, security, Actions permissions]
    repos --> meta[Metadata, report only]
    ruleset & tags & settings & meta & report --> summary[Job summary, private repos only counted]
```

One run walks every repository the token reaches (archived and forks excluded), so a repository created tomorrow is covered without being named. Each one is compared with the standard and written in one change when `apply` is true; otherwise the run only reports.

- The required checks are a standard, not a discovery: the same names for every repository, never read from workflow files, so a job that runs for one bot cannot become required.
- A ruleset requiring a name nobody reports blocks every pull request for good, so the ruleset is written only after a job with exactly that name is seen on the default branch head or the latest open or merged pull request.
- Private repositories are only counted, never named, in the log, the summary and the `report` output, because a scheduled run in a public repository is readable by anyone.
- A GitHub App token lasts an hour; a fine-grained personal token cannot gain an expiry once created.
- Metadata is never written, only reported: the wording of a description is a human decision.

## Getting started

Requires Docker only.

```sh
docker compose up --watch
```

This installs the dependencies inside the container and runs the tests in watch mode; saving a file reruns them. The first run also installs the lefthook hooks, which run ESLint and Prettier on the staged files before each commit and `verify`, `audit` and alint before each push, in the container; if the hooks are missing, write them with `docker compose run --rm dev bunx lefthook install`. Run the full checks by hand with:

```sh
docker compose run --rm dev bun run verify
```

`dist/` is committed because the action runs it directly; CI and `verify` fail when it is stale, so commit the output of `docker compose run --rm dev bun run build`.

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
              uses: actions/create-github-app-token@<sha>
              with:
                  client-id: ${{ vars.APP_CLIENT_ID }}
                  private-key: ${{ secrets.APP_PRIVATE_KEY }}
                  owner: ${{ github.repository_owner }}
            - uses: Jubstaaa/protect-main@v1
              with:
                  token: ${{ steps.app.outputs.token }}
                  apply: true
                  required-checks: check,title / title
```

Every input and its default is described in [`action.yml`](action.yml). The `metadata-violations` output counts metadata and `missing-required-check` findings, and `fail-on-metadata` fails the run on them once every repository is processed.

### What it writes

- A ruleset named `protect-main` on the default branch: no deletion, no force push, changes through a pull request with no approval required, and every check in `required-checks` passing (`strict-checks` also requires an up-to-date branch, which forces the next pull request to rebase after every merge). Until a repository has reported every required check, its ruleset holds the other rules and the repository is reported as `missing-required-check`. A ruleset that already matches is not rewritten.
- With `release-app`, a ruleset named `protect-main-tags` on every tag: no creation, deletion or update, with that App as the only bypass actor, so only it can tag a release and move the major tag onto it.
- With `remove-rulesets`, the named rulesets it replaces are deleted, for example hand-made tag rulesets. A tag ruleset is removed only where `protect-main-tags` is in place.
- Repository settings: delete branch on merge, only the `merge-methods` allowed (squash commits use the pull request title and body), wiki, projects and discussions off, Update branch and auto-merge on.
- Security features: Dependabot alerts, secret scanning and push protection. A private repository without GitHub Secret Protection answers 403 or 422, which is reported as `unavailable`, not a failure. So is a tag ruleset the release App cannot bypass because it is not installed on the repository.
- Actions permissions: SHA pinning required, read-only workflow token, workflows cannot approve pull requests; the `allowed_actions` policy is sent back unchanged.
- With `delete-merged-branches`, branches whose latest pull request is merged or closed and that still point at its last commit. The default branch, protected branches and branches with unmerged commits are kept and reported.

### The token

Install the App on the repositories to cover, or on all of them so new ones are included, with these repository permissions:

| Permission                     | Why                                                                         |
| ------------------------------ | --------------------------------------------------------------------------- |
| Administration: Read and write | the ruleset, settings, security features and Actions permissions            |
| Pull requests: Read            | the latest pull request heads; without it every private repository is a 403 |
| Actions: Read                  | the jobs that verify the required checks                                    |

`GITHUB_TOKEN` cannot do this: it has no administration scope and reaches only its own repository.

### From the command line

```sh
GITHUB_TOKEN=<token> npx github:Jubstaaa/protect-main --owner <account> --all
GITHUB_TOKEN=<token> npx github:Jubstaaa/protect-main --owner <account> --apply my-repo other-repo
```

It is a dry run unless `--apply` is given. The flags match the action's inputs, and `--no-<input>` turns a boolean input off.

## Deployment

release-please cuts the release from the conventional commits on `main` with an App token, so its pull request starts the required checks, and moves the `v1` tag onto it so `@v1` stays on the newest release.

## License

[MIT](LICENSE)
