# Plan W5 — CI (GitHub Actions)

**Owner:** orchestrator (small, single-file-ish task, so no subagent).
**Scope:** `.github/workflows/ci.yml`, `infra/github-oidc.ts` (+ wiring in `infra/index.ts`), `cms/package.json` (`typecheck` script), docs.

## Jobs (on push to `main` and on pull requests)
| Job | Steps |
|---|---|
| `web` | `npm ci` → `lint` → `test` → `build` |
| `functions` | `npm ci` → `typecheck` → `test` → `build` |
| `cms` | `npm ci` → `typecheck` (`tsc --noEmit`; no `strapi build`, it's slow and adds nothing for an API-only CMS) |
| `infra` | `npm ci` → `typecheck` → build functions → `pulumi preview` (stack `dev`) |

Each package keeps its own `package-lock.json`, so each job uses `setup-node` cache keyed on that lockfile. Node 24 LTS (the Lambda bundles still target node22 through esbuild).

## `pulumi preview` credentials, no long-lived AWS keys
- **AWS:** GitHub OIDC → `sts:AssumeRoleWithWebIdentity` into `monkey-academy-<stack>-ci-preview`. Created by Pulumi itself, only when `githubOidcSubPrefix` config is set.
- Trust is limited to `<subPrefix>:pull_request` and `<subPrefix>:ref:refs/heads/main` (immutable subject prefix from the GitHub API). Fork PRs never get OIDC tokens or secrets.
- **Update after the first CI run:** the DynamoDB table's diff calls `dynamodb:DescribeTable`, so the role gets that one action on the project's table. Original assumption, kept for the record: **No AWS permissions attached.** `pulumi preview` diffs code against the Pulumi Cloud state, and the program makes no AWS data-source calls. The provider only calls `sts:GetCallerIdentity`, which needs no IAM permission. If we later add `--refresh` or `aws.get*` invokes, attach a scoped read policy then.
- **Pulumi:** `PULUMI_ACCESS_TOKEN` repository secret. This decrypts stack secrets, so the preview job runs only on `main` and same-repo PRs.
- **Role ARN:** `AWS_CI_ROLE_ARN` repository variable (not secret).

## Manual steps (user)
1. `pulumi config set githubOidcSubPrefix "$(gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix)"` → `pulumi up` → `pulumi stack output ciRoleArn`.
2. Create a Pulumi access token (app.pulumi.com → Personal access tokens).
3. `gh secret set PULUMI_ACCESS_TOKEN` and `gh variable set AWS_CI_ROLE_ARN --body <arn>`.
4. Push.
