# Testing

## Automated
```bash
npm test               # vitest: 20 tests
npm run typecheck
npm run render:sample  # renders sample, long and short PDFs into ./sample-output for visual inspection
node scripts/sync-schema.mjs --check
```

**`src/doc/layout.test.ts`** tests the layout engine and schema:
- the standard, short (single-page) and long (11-page) documents
- no text outside the margins and no overlapping text
- no blank pages and no orphaned headings
- repagination after an edit
- exact text wrapping
- the schema accepts valid input, fills defaults for missing optional fields, rejects invalid AI output, and flags
  timing mismatches

**`src/doc/markup.test.ts`** tests the editor markup and the "Format existing content" parser. It checks round-trips
without content loss and that pasted text is preserved in full.

**`tests/edge-pipeline.test.ts`** tests the Edge Function core with a fake provider:
- prompt-injection neutralisation
- memory and request formatting
- valid output accepted, including output inside a code fence
- one repair round-trip, including a timing repair
- invalid output twice results in an error, never a fake success
- quota errors are passed through unchanged

**CI** also runs `deno check` on every Edge Function.

**Database and RLS.** These were verified against PostgreSQL 16 during development:
- the migration applies cleanly
- scoped retrieval excludes non-matching subjects
- similarity detection works
- a second user sees 0 rows and cannot insert rows for the owner

To repeat this, apply the migration to a Supabase branch or local stack, then run the SQL in the next section as two
different users.

## RLS check (Supabase SQL editor)
```sql
-- As the owner (via the app) create a memory, then in SQL editor:
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000000';  -- any other uuid
select count(*) from ai_memories;          -- expected: 0
select count(*) from generated_documents;  -- expected: 0
reset role;
```

## Acceptance checklist (Phase 1)
| # | Step | Expected result |
|---|---|---|
| 1 | Sign in | The dashboard opens with the persona and your name. |
| 2 | Training Centre → Teach: “Always end with a plenary that checks every objective.” → **Extract rules with AI** → **Approve** | The rule appears in **Saved memory**. |
| 3 | Refresh the page | The rule is still there, stored in Supabase. |
| 4 | Lesson Planner → AI Generate → describe a 60-minute lesson → **Generate** | The editor opens. The green banner lists the applied rule. |
| 5 | Inspect the plan | It contains a plenary checking the objectives, and its timings total 60 minutes. |
| 6 | (Implicit) | The schema validated the output; otherwise you would see an error, not a document. |
| 7 | Preview | The Canva-style design appears, with sections stacked vertically. |
| 8 | Edit a section and add several paragraphs → **Apply** | The page count increases. You are offered **Teach the AI from your edit?** |
| 9 | (Same as 8) | The repagination is automatic. |
| 10 | **Download PDF** | A real A4 PDF downloads. Its text is selectable and its page count matches the preview. |
| 11 | **Save** | The "Unsaved changes" badge disappears and a new version appears in **Versions**. |
| 12 | Sign out, then sign in | The document and the memory are still present. |
| 13 | Sign in on another device | The same data is available. |

Also try:
- **Format My Content** with no Gemini key: it works with no AI.
- Remove the key or exceed the quota: you get a clear error and your request is kept.
- Go offline in the editor: the local copy is kept and **Restore** is offered on reload.
- Use a phone (about 390 px wide): the bottom navigation appears and the layout is usable.
- Deploy to Pages and refresh a deep link such as `#/training`: it loads.
