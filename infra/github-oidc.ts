import * as aws from '@pulumi/aws';
import * as pulumi from '@pulumi/pulumi';

const GITHUB_OIDC_URL = 'https://token.actions.githubusercontent.com';

/**
 * IAM role GitHub Actions assumes via OIDC to run `pulumi preview` (no long-lived AWS keys).
 *
 * Trust: only `main` pushes and same-repo pull requests (fork PRs never get OIDC tokens).
 * `subPrefix` is the `sub` claim prefix GitHub uses for the repo. With immutable subjects (the
 * default for new repos) it includes owner and repo IDs, e.g. `repo:owner@123/name@456`, so a
 * renamed or re-created repo can't assume the role. Get it with:
 *   gh api repos/<owner>/<repo>/actions/oidc/customization/sub -q .sub_claim_prefix
 * Permissions: almost none. `pulumi preview` diffs the program against the Pulumi Cloud state,
 * and most resources diff without calling AWS. The exception (found in CI, not guessed): the
 * DynamoDB table's diff calls `dynamodb:DescribeTable`. So the role gets exactly that, on the
 * project's tables only. Add scoped reads if `--refresh` or `aws.get*` calls are introduced.
 */
export function createGithubCiRole(
  prefix: string,
  subPrefix: string,
  dynamoTableArns: pulumi.Input<string>[],
): aws.iam.Role {
  // One provider per account and URL. GitHub's tokens are verified against its JWKS, so
  // AWS ignores the thumbprint for this issuer, but the API still requires a value.
  const provider = new aws.iam.OpenIdConnectProvider('github-oidc', {
    url: GITHUB_OIDC_URL,
    clientIdLists: ['sts.amazonaws.com'],
    thumbprintLists: ['6938fd4d98bab03faadb97b34396831e3780aea1'],
  });

  const role = new aws.iam.Role('ci-preview', {
    name: `${prefix}-ci-preview`,
    description: 'GitHub Actions: pulumi preview (DescribeTable only)',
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

  new aws.iam.RolePolicy('ci-preview-read', {
    role: role.id,
    policy: pulumi.output(dynamoTableArns).apply((arns) =>
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: ['dynamodb:DescribeTable'], Resource: arns }],
      }),
    ),
  });

  return role;
}
