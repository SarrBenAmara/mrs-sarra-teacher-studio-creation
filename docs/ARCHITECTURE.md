# Architecture

## 1. Analysis of the references

**UI showcase.** The showcase sets the visual direction:

- A deep plum, collapsible sidebar with the circular persona at the top.
- Lavender and soft-pink accents on warm white.
- Rounded cards, a grid of quick-action tiles, and pill-shaped mode tabs in the Lesson Planner (AI Generate · Format My Content · From Template).
- A mobile layout with a bottom navigation bar and a central "+" button.

The app follows this closely. Fredoka is used for display text and Nunito for body text.

**Persona.** The uploaded circular "Reading is a Superpower" artwork is the application identity. It is used
**unaltered**: the original file is kept as `public/brand/persona.png`, and only *scaled* copies (64–512 px) are
generated for icons and the PWA. It appears on:

- the login screen
- the sidebar and header
- the dashboard hero
- loading screens and empty states
- the profile page
- mobile navigation
- document headers (top-left image slot)

**Canva lesson plan.** The template is the six-page "Tourism lesson plan", read through the Canva connector. Its
design language:

- a navy frame around a white page
- a large rounded "LESSON PLAN" title
- school logos at the top
- an information grid of navy label pills (SUBJECT / DATE / TOPIC / SECTION) with grey value boxes, repeated on every
  page
- navy rounded section bars with white capitals
- light-grey rounded content panels
- red target-icon bullets for objectives

The Canva export shows some layout faults that the new engine fixes on purpose:

- text clipped inside fixed boxes (pages 3–5)
- two sections side by side with overlapping text
- a stray "page 6 of 6" used as a section heading

`CLASSIC_TEMPLATE` (`src/doc/template.ts`) recreates the design programmatically. Content is never hardcoded,
sections are always stacked vertically, and the page count is dynamic. The school logos are not reproduced, because
the software is independent. The left image slot shows the persona, and a `logo` slot exists for the Template Studio.

## 2. System overview

```
Browser (GitHub Pages, React PWA)
  │  anon key + user JWT (RLS-limited)          no AI keys ever
  ├──► Supabase PostgREST ── PostgreSQL (RLS on every table)
  ├──► Supabase Auth (signup disabled, single owner)
  └──► Supabase Edge Functions (verify JWT, optional OWNER_EMAIL lock, rate limit)
            ├── retrieval (memories · examples · knowledge) under the caller's RLS
            ├── prompt construction (delimited, injection-neutralised)
            ├── AIProvider interface ──► Gemini (others pluggable)
            ├── zod validation + one repair round-trip (never fabricates)
            └── save draft + version + history/usage logs
```

## 3. Database schema (migration `20261130000001_init.sql`)

| Table | Purpose |
|---|---|
| `profiles`, `user_settings` | Created by trigger on sign-up. Holds display name, theme, language, provider/model, temperature and hourly limit. |
| `ai_memories` | `instruction`, `category`, `scope` (global/document_type/subject/year_group/document), `scope_value`, `source`, `priority` 0–100, `is_active`, `approval_status` (proposed/approved/rejected), timestamps. Has a generated `tsvector` and a trigram index. |
| `memory_categories` | Custom categories (reserved for the UI expansion). |
| `ai_corrections` | Before/after text, the chosen scope, and a link to the resulting memory. |
| `approved_examples` | A *snapshot* of an excellent document, so it survives deletion of the original. |
| `templates`, `template_versions` | Template configs (JSON). The built-in Canva template is created for each account on first use. |
| `generated_documents`, `document_versions` | Structured content (JSONB) stored separately from any PDF, plus full version history. |
| `knowledge_documents`, `knowledge_chunks` | Library schema with a status lifecycle (uploaded → processing → indexed → ready / failed) and full-text search. Processing is Phase 2. |
| `generation_history`, `ai_usage` | Written only by Edge Functions (service role). Readable by the owner. |
| `subjects`, `class_profiles` | Lightweight now. Class notes are never sent to the AI. |

Every user table has `owner_id` (default `auth.uid()`), foreign keys with safe cascade or set-null rules, check
constraints, timestamps, indexes, and four owner-only RLS policies. Storage buckets `knowledge`, `exports` and
`branding` are **private**, and access is limited to the `<uid>/…` prefix.

SQL helpers run with `SECURITY INVOKER`, so RLS applies to them as well:

- `retrieve_memories(doc_type, subject, year_group, document_id, query, limit)` ranks memories by scope specificity,
  then priority, then `ts_rank` keyword relevance.
- `find_similar_memories(candidate)` uses `pg_trgm` similarity for duplicate and conflict detection.
- `dashboard_stats()` returns real counts and seven-day activity.

## 4. Generation pipeline (`supabase/functions/generate-lesson`)

1. Authenticate the JWT. If `OWNER_EMAIL` is set, also require that email.
2. Document type = `lesson_plan`.
3. Subject, year group and curriculum come from the form fields.
4. and 5. Retrieve applicable memories (scoped, active, approved, ranked, at most 40).
6. Retrieve up to two approved examples, same subject first (compacted).
7. Retrieve knowledge-library chunks by full-text search, plus any uploaded resources.
8. Build the prompt:
   - mandatory rules
   - the priority order: mandatory, then the current request, then specific memories, then examples
   - `<saved_memory>`, `<approved_example>` and `<reference_material>` blocks, each neutralised so it cannot close or
     forge a delimiter
   - `<current_request>`
9. Request JSON output from the provider.
10. Validate with zod. Check timing totals and duplicate IDs. Make at most one repair request. If it still fails, return
    `invalid_response`. A fake result is never substituted.
11. The client renders the content.
12. Save it as a draft with version 1, and log the history (including which memory IDs were applied) and token usage.

Because only *matching* memories are sent, the request stays small as memory grows. The `knowledge_chunks` table is
ready for a `pgvector` embedding column in Phase 2 to add semantic search.

## 5. Document engine

`layoutLesson(doc, template, fonts)` returns pages of absolutely positioned draw items (rectangles, circles, text,
images). The browser preview (SVG) and the PDF (`pdf-lib`) both draw these same items. Font metrics come from the same
TTF files, with kerning and ligatures disabled in all three places, so line breaks match exactly.

Rules enforced, and covered by tests:

- Nothing is drawn outside the margins.
- No text overlaps.
- There are no blank pages.
- Font size is never reduced to fit.
- A heading must have at least two lines after it on the same page, otherwise it moves to the next page.
- A table header always stays with its first row and repeats on continuation pages. Only rows taller than a page are
  split, and the split is marked.
- A section that continues onto a new page gets a "(continued)" bar.
- The footer shows "page X of Y".

Word export can be added later as another renderer of the same structured content.

## 6. Security summary

- The anon key is public by design. RLS restricts every row to its owner, and the tests prove a second user sees 0 rows
  and cannot insert into the owner's data.
- AI keys exist only in Supabase secrets and never reach the browser, local storage or the repository. The CI build
  fails if a key-like string appears in the bundle.
- Edge Functions:
  - verify the JWT on the server
  - optionally lock to a single email
  - limit requests per user per hour
  - validate request size and file type
  - restrict CORS through `ALLOWED_ORIGINS`
- Uploaded content is treated as data and never as instructions (delimiters are neutralised).
- No student personal data is sent to AI providers. Class notes are never included in prompts.

## 7. Implementation sequence

| Phase | Scope | Status |
|---|---|---|
| 1 | Shell, branding, auth, dashboard, schema/RLS, Gemini adapter, Lesson Planner (3 modes), editor, Canva template, PDF, Training Centre, retrieval, Document Library, AI/Personal settings, PWA | **Done** |
| 2 | Knowledge Library uploads, server-side extraction, chunking and embeddings (pgvector), Template Studio editor (colours, fonts, logos, margins), Worksheet Creator, Exam Creator (marks validation, answer keys, adapted versions), Word export | Next |
| 3 | Presentation Creator (PDF/PPTX), Educational Games, Academic Management | Planned |
| 4 | Interactive Classroom (Supabase Realtime), more AI providers | Planned |

To add a provider, create `supabase/functions/_shared/providers/<name>.ts` that implements `AIProvider`, register it
in `providers/index.ts`, and set its secret. Memory, templates and documents are unaffected.
