// Pulls published onboarding content from Strapi into the snapshot the demo build ships.
//   npm run content:pull                       (Strapi at http://localhost:1337)
//   CMS_URL=https://cms.example npm run content:pull
// Writes nothing unless the response passes checkOnboarding(), so a bad pull can't break the demo.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { checkOnboarding } from './content-check.mjs';

const base = (process.env.CMS_URL ?? 'http://localhost:1337').replace(/\/+$/, '');
const out = fileURLToPath(new URL('../src/content/onboarding.snapshot.json', import.meta.url));

function fail(message) {
  console.error(`content:pull failed: ${message}`);
  process.exit(1);
}

let data;
try {
  const res = await fetch(`${base}/api/onboarding`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) fail(`${base}/api/onboarding responded with ${res.status}`);
  data = await res.json();
} catch (err) {
  fail(`could not reach ${base}/api/onboarding (${err instanceof Error ? err.message : err}). Is Strapi running?`);
}

const problems = checkOnboarding(data);
if (problems.length) fail(`content is not shippable:\n  - ${problems.join('\n  - ')}`);

data.questions.sort((a, b) => a.order - b.order);
await writeFile(out, `${JSON.stringify(data, null, 2)}\n`);
console.log(
  `content:pull wrote ${data.questions.length} questions and ${data.plans.length} plans to src/content/onboarding.snapshot.json`,
);
