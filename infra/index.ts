import * as aws from '@pulumi/aws';
import * as pulumi from '@pulumi/pulumi';
import { createLambda } from './lambda';

const config = new pulumi.Config();
const stack = pulumi.getStack();
const prefix = `monkey-academy-${stack}`;

// CORS origins for the browser-facing checkout endpoint. Add the prod domain later:
//   pulumi config set --path 'allowedOrigins[1]' https://example.com
const allowedOrigins = config.getObject<string[]>('allowedOrigins') ?? ['http://localhost:5173'];

// Cap on concurrent executions for the public endpoint. New AWS accounts often have an
// account-wide limit of 10, and Lambda refuses any reservation that would leave fewer
// than 10 unreserved — in that case set it to -1 (no reservation).
const reservedConcurrency = config.getNumber('reservedConcurrency') ?? 5;

// --- Secrets --------------------------------------------------------------------------
// `pulumi config set --secret stripeSecretKey sk_test_...` → encrypted in Pulumi.dev.yaml
// and in state; stored in AWS as an SSM SecureString (default aws/ssm KMS key).
const stripeSecretKey = new aws.ssm.Parameter('stripe-secret-key', {
  name: `/monkey-academy/${stack}/stripe-secret-key`,
  type: aws.ssm.ParameterType.SecureString,
  value: config.requireSecret('stripeSecretKey'),
  description: 'Stripe secret key (test mode) for the checkout Lambda',
});

// --- checkout Lambda ------------------------------------------------------------------
const checkout = createLambda('checkout', {
  functionName: `${prefix}-checkout`,
  codeDir: '../functions/dist/checkout',
  environment: {
    // Parameter NAME only; the function reads + caches the value at cold start.
    STRIPE_SECRET_PARAM: stripeSecretKey.name,
  },
  ssmParameters: [stripeSecretKey],
  reservedConcurrentExecutions: reservedConcurrency,
  functionUrl: {
    cors: {
      allowOrigins: allowedOrigins,
      allowMethods: ['POST'],
      allowHeaders: ['content-type'],
      maxAge: 3600,
    },
  },
});

export const checkoutUrl = checkout.url!.functionUrl;
export const checkoutFunctionName = checkout.fn.name;
export const checkoutLogGroup = checkout.logGroup.name;
