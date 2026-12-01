// Copies the shared schemas into the Supabase Edge Functions folder (Deno),
// rewriting the zod import to an npm: specifier. Run: node scripts/sync-schema.mjs
// Pass --check to fail if a copy is out of date (used in CI).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const files = ['lessonSchema.ts', 'examSchema.ts'];
let stale = false;
for (const f of files) {
  const src = readFileSync(`src/doc/${f}`, 'utf8')
    .replace("from 'zod';", "from 'npm:zod@3.23.8';")
    .replace(/^\/\*\*[\s\S]*?\*\/\n/, `// GENERATED from src/doc/${f} by scripts/sync-schema.mjs — do not edit.\n`);
  const out = `supabase/functions/_shared/${f}`;
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== src) { console.error(`${out} is out of date. Run: node scripts/sync-schema.mjs`); stale = true; }
  } else {
    writeFileSync(out, src);
    console.log('Wrote', out);
  }
}
if (stale) process.exit(1);
if (process.argv.includes('--check')) console.log('Schema copies are in sync.');
