// Copies the shared lesson schema into the Supabase Edge Functions folder (Deno),
// rewriting the zod import to an npm: specifier. Run: node scripts/sync-schema.mjs
// Pass --check to fail if the copy is out of date (used in CI).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const src = readFileSync('src/doc/lessonSchema.ts', 'utf8')
  .replace("from 'zod';", "from 'npm:zod@3.23.8';")
  .replace(/^\/\*\*[\s\S]*?\*\/\n/, '// GENERATED from src/doc/lessonSchema.ts by scripts/sync-schema.mjs — do not edit.\n');
const out = 'supabase/functions/_shared/lessonSchema.ts';
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== src) {
    console.error('Edge function schema is out of date. Run: node scripts/sync-schema.mjs');
    process.exit(1);
  }
  console.log('Schema copy is in sync.');
} else {
  writeFileSync(out, src);
  console.log('Wrote', out);
}
