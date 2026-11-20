// Bundles each Lambda handler into its own folder under dist/, so Pulumi can zip
// exactly one folder per function (FileArchive('../functions/dist/<name>')).
//
// Output is ESM with the `.mjs` extension. Lambda only treats `.js` as ESM when a
// package.json with "type": "module" sits next to it inside the zip; `.mjs` is ESM
// unconditionally, so the artifact is self-describing. Handler string: `index.handler`
// (Lambda resolves index.mjs automatically).
import { build } from 'esbuild';
import { rm } from 'node:fs/promises';

// Add 'stripe-webhook' here in wave 2 (src/stripe-webhook/index.ts → dist/stripe-webhook/index.mjs).
const handlers = ['checkout'];

await rm('dist', { recursive: true, force: true });

await Promise.all(
  handlers.map((name) =>
    build({
      entryPoints: [`src/${name}/index.ts`],
      outfile: `dist/${name}/index.mjs`,
      bundle: true,
      platform: 'node',
      target: 'node22',
      format: 'esm',
      // Unminified + no sourcemap: stack traces in CloudWatch are readable as-is
      // (no --enable-source-maps needed). ~1.5 MB raw / a few hundred KB zipped,
      // mostly @aws-sdk/client-ssm, which we bundle to pin its version rather than
      // relying on whatever SDK the nodejs22.x runtime ships.
      sourcemap: false,
      minify: false,
      legalComments: 'none',
      logLevel: 'info',
      // Bundled CJS dependencies may call require() for Node built-ins, which ESM
      // output can't do natively ("Dynamic require of 'x' is not supported").
      // Provide a real `require` via createRequire.
      banner: {
        js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
      },
    }),
  ),
);
