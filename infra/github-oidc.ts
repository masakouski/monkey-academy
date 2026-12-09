import * as aws from '@pulumi/aws';

const GITHUB_OIDC_URL = 'https://token.actions.githubusercontent.com';

/**
 * IAM role GitHub Actions assumes via OIDC to run `pulumi preview` (no long-lived AWS keys).
 *
 * Trust: only `main` pushes and same-repo pull requests (fork PRs never get OIDC tokens).
 * `subPrefix` is the `sub` claim prefix GitHub uses for the repo. With immutable subjects (the
 * default for new repos) it includes owner and repo IDs, e.g. `repo:owner@123/name@456`, so a
 * renamed or re-created repo can't assume the role. Get it with:
 *   gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix
 * Permissions: none. `pulumi preview` diffs the program against the Pulumi Cloud state and this
 * program makes no AWS data-source calls; the provider only calls sts:GetCallerIdentity, which
 * needs no IAM permission. Attach a scoped read policy if `--refresh` or `aws.get*` is added.
 */
export function createGithubCiRole(prefix: string, subPrefix: string): aws.iam.Role {
  // One provider per account and URL. GitHub's tokens are verified against its JWKS, so
  // AWS ignores the thumbprint for this issuer, but the API still requires a value.
  const provider = new aws.iam.OpenIdConnectProvider('github-oidc', {
    url: GITHUB_OIDC_URL,
    clientIdLists: ['sts.amazonaws.com'],
    thumbprintLists: ['6938fd4d98bab03faadb97b34396831e3780aea1'],
  });

  return new aws.iam.Role('ci-preview', {
    name: `${prefix}-ci-preview`,
    description: 'GitHub Actions: pulumi preview (identity only, no permissions)',
    maxSessionDuration: 3600,
    assumeRolePolicy: provider.arn.apply((arn) =>
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Federated: arn },
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
              StringLike: {
                'token.actions.githubusercontent.com:sub': [
                  `${subPrefix}:pull_request`,
                  `${subPrefix}:ref:refs/heads/main`,
                ],
              },
            },
          },
        ],
      }),
    ),
  });
}
