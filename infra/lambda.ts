import * as fs from 'node:fs';
import * as path from 'node:path';
import * as aws from '@pulumi/aws';
import * as pulumi from '@pulumi/pulumi';

export interface LambdaOptions {
  /** Physical function name. Explicit so the log group name `/aws/lambda/<name>` is known up front. */
  functionName: string;
  /** Folder with the esbuild output (must contain `index.mjs`), e.g. `../functions/dist/checkout`. */
  codeDir: string;
  /** Plain env vars. Only SSM parameter *names* here — never secret values. */
  environment?: Record<string, pulumi.Input<string>>;
  /** SSM parameters the function may read via `ssm:GetParameter` (least privilege: exact ARNs). */
  ssmParameters?: aws.ssm.Parameter[];
  /**
   * Extra IAM statements for the execution role, attached as one inline policy
   * `<name>-extra` (only created when non-empty, so existing URNs don't change).
   */
  policyStatements?: pulumi.Input<aws.iam.PolicyStatement>[];
  /** `-1` means "no reservation" (uses the shared unreserved pool). */
  reservedConcurrentExecutions?: number;
  memorySize?: number;
  timeout?: number;
  /** Public HTTPS endpoint. CORS is optional (Stripe webhooks don't need it). */
  functionUrl?: {
    cors?: aws.types.input.lambda.FunctionUrlCors;
  };
  logRetentionInDays?: number;
}

export interface CreatedLambda {
  fn: aws.lambda.Function;
  role: aws.iam.Role;
  logGroup: aws.cloudwatch.LogGroup;
  url?: aws.lambda.FunctionUrl;
}

/**
 * One Lambda with everything it needs: execution role, log group with retention,
 * scoped SSM read policy, optional extra inline policy, and (optionally) a public Function URL.
 * Used for both `checkout` and `stripe-webhook`.
 */
export function createLambda(name: string, opts: LambdaOptions): CreatedLambda {
  const codeDir = path.resolve(opts.codeDir);
  if (!fs.existsSync(path.join(codeDir, 'index.mjs'))) {
    throw new Error(
      `${codeDir}/index.mjs not found — run \`npm run build\` in functions/ before pulumi preview/up.`,
    );
  }

  const role = new aws.iam.Role(`${name}-role`, {
    assumeRolePolicy: aws.iam.assumeRolePolicyForPrincipal({ Service: 'lambda.amazonaws.com' }),
  });

  // CloudWatch Logs: logs:CreateLogGroup / CreateLogStream / PutLogEvents.
  const basicExecution = new aws.iam.RolePolicyAttachment(`${name}-basic-execution`, {
    role: role.name,
    policyArn: aws.iam.ManagedPolicy.AWSLambdaBasicExecutionRole,
  });

  const dependsOn: pulumi.Resource[] = [basicExecution];

  if (opts.ssmParameters && opts.ssmParameters.length > 0) {
    // Inline policy: GetParameter on these exact parameter ARNs only.
    // SecureStrings encrypted with the AWS-managed `aws/ssm` key don't need an
    // explicit kms:Decrypt grant (the key policy allows use via SSM in this account).
    // If you switch to a customer-managed KMS key, add kms:Decrypt on that key ARN.
    const ssmPolicy = new aws.iam.RolePolicy(`${name}-ssm-read`, {
      role: role.id,
      policy: pulumi.jsonStringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: ['ssm:GetParameter'],
            Resource: opts.ssmParameters.map((p) => p.arn),
          },
        ],
      }),
    });
    dependsOn.push(ssmPolicy);
  }

  if (opts.policyStatements && opts.policyStatements.length > 0) {
    const extraPolicy = new aws.iam.RolePolicy(`${name}-extra`, {
      role: role.id,
      policy: pulumi.jsonStringify({
        Version: '2012-10-17',
        Statement: opts.policyStatements,
      }),
    });
    dependsOn.push(extraPolicy);
  }

  // Created before the function so Lambda doesn't auto-create one with infinite retention.
  const logGroup = new aws.cloudwatch.LogGroup(`${name}-logs`, {
    name: `/aws/lambda/${opts.functionName}`,
    retentionInDays: opts.logRetentionInDays ?? 7,
  });
  dependsOn.push(logGroup);

  const fn = new aws.lambda.Function(
    name,
    {
      name: opts.functionName,
      runtime: aws.lambda.Runtime.NodeJS22dX,
      architectures: ['arm64'],
      // esbuild emits index.mjs; Lambda resolves `index.handler` → index.mjs (ESM).
      handler: 'index.handler',
      code: new pulumi.asset.FileArchive(codeDir),
      role: role.arn,
      memorySize: opts.memorySize ?? 256,
      timeout: opts.timeout ?? 10,
      reservedConcurrentExecutions: opts.reservedConcurrentExecutions ?? -1,
      environment: opts.environment ? { variables: opts.environment } : undefined,
    },
    { dependsOn },
  );

  let url: aws.lambda.FunctionUrl | undefined;
  if (opts.functionUrl) {
    // With authorizationType NONE, the provider automatically adds the resource-based
    // policy statements AWS requires for public URLs (lambda:InvokeFunctionUrl and
    // lambda:InvokeFunction with InvokedViaFunctionUrl=true). No aws.lambda.Permission needed.
    url = new aws.lambda.FunctionUrl(`${name}-url`, {
      functionName: fn.name,
      authorizationType: 'NONE',
      cors: opts.functionUrl.cors,
    });
  }

  return { fn, role, logGroup, url };
}
