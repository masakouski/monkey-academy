import * as aws from '@pulumi/aws';
import * as pulumi from '@pulumi/pulumi';

/**
 * Pulumi secret config → SSM Parameter Store `SecureString` (default `aws/ssm` KMS key).
 *
 * `pulumi config set --secret <configKey> <value>` keeps the value encrypted in
 * Pulumi.<stack>.yaml and in state. The parameter lives at `/monkey-academy/<stack>/<slug>`;
 * Lambdas get only that *name* in an env var and read the value at cold start.
 *
 * The Pulumi logical name is the slug, so `stripe-secret-key` keeps the URN it had in wave 1
 * (no replacement on update).
 */
export function secureParameter(
  config: pulumi.Config,
  configKey: string,
  slug: string,
  description: string,
): aws.ssm.Parameter {
  return new aws.ssm.Parameter(slug, {
    name: `/monkey-academy/${pulumi.getStack()}/${slug}`,
    type: aws.ssm.ParameterType.SecureString,
    value: config.requireSecret(configKey),
    description,
  });
}
