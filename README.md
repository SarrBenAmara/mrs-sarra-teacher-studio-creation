# Mrs Sarra — Teacher Studio

A private, teachable educational workspace owned by Mrs Sarra Ben Amara. It is not affiliated with any institution.
It generates professional lesson plans, **remembers her rules and corrections permanently**, and exports **real A4 PDFs**
that look like her original Canva lesson-plan design.

> **Phase 1 status: functional MVP.** Authentication, dashboard, Lesson Planner (3 modes), AI Training Centre,
> permanent memory with retrieval, structured editor, PDF engine, Document Library, AI Engine Settings and Personal
> Settings all work end-to-end. Later modules appear in the navigation marked **Soon** and are not presented as working.

| | |
|---|---|
| Frontend | React 18 · TypeScript · Vite · Tailwind CSS · Lucide · PWA |
| Hosting | GitHub Pages via GitHub Actions (free) |
| Backend | Supabase: PostgreSQL · Auth · Storage · Edge Functions · Row Level Security (free tier is enough) |
| AI | Google Gemini through a provider-independent adapter (Claude, OpenAI, Groq, OpenRouter, Ollama planned) |
| PDF | Own layout engine + `pdf-lib` with embedded open-licence fonts. Text is selectable and print-quality. |

## What works in Phase 1

- **Private login.** Public sign-up is disabled, only the owner account exists, and routes are protected. Every table uses
  Row Level Security, and the Edge Functions verify the user's token on the server. Password recovery is included.
- **Lesson Planner:**
  - **AI Generate.** Turns a natural-language request, plus optional fields, into a structured lesson plan.
  - **Format My Content.** Paste a finished plan. Sections are detected and you can reassign, reorder, merge or delete them.
    **No AI is used and nothing is rewritten.**
  - **From Resources.** Upload PDF, Word, text or image files. Text is extracted with page numbers and sent as
    *untrusted reference data*. Anything the AI cannot verify is flagged in "Please verify before teaching".
- **Structured editor.** Edit, reorder, add, remove and regenerate individual sections. The preview repaginates live.
  You also get version history, duplication, favourites, status and folders.
- **PDF engine.** The preview and the PDF come from the *same* layout calculation. The engine handles A4, automatic
  wrapping and page breaks, repeated headers, page numbers, tables whose header row repeats, and headings that are never
  left alone at the bottom of a page. It never shrinks text to fit.
- **AI Training Centre.** You can:
  - Teach rules in your own words. The AI proposes clean rules and you approve them; you can also save a rule exactly as
    written without AI.
  - When you correct a section, choose a scope: this document, this document type, this subject, this year group, or
    global.
  - Mark approved examples, and search, edit, disable, delete and prioritise memories.
  - See duplicate and conflict detection.
  - Import and export memories, and download a full backup.
- **Retrieval.** Each generation retrieves only the matching active memories (by scope, priority and keyword
  relevance), up to two approved examples, and any indexed library text. The whole database is never sent.
- **Dashboard.** All figures come from real data.
- **Document Library.** Search, filters, sort, favourites, folders, preview/edit, duplicate, download and delete.
- **AI Engine Settings.** Provider status with a masked key, a live model list, temperature, a server-enforced hourly
  limit, a connection test, token usage and generation history.
- **PWA.** Installable, with cached interface assets and offline local drafts. AI generation needs a connection.

## Quick start (local)

```bash
npm install
cp .env.example .env.local          # fill in your Supabase URL + anon key
npm run dev                          # http://localhost:5173
npm test                             # 20 automated tests (layout, markup, AI pipeline)
npm run render:sample                # writes sample PDFs to ./sample-output
```

Full setup, in order:

1. [docs/SUPABASE.md](docs/SUPABASE.md): create the project, run the migration, create the owner account and deploy
   the functions.
2. [docs/GEMINI.md](docs/GEMINI.md): get a Gemini key and store it as a Supabase secret.
3. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): publish on GitHub Pages.
4. [docs/TESTING.md](docs/TESTING.md): automated tests plus the acceptance checklist.
5. [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)

Architecture, schema and roadmap are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```
src/
  doc/                 Document engine (independent of the AI)
    lessonSchema.ts    Structured lesson model + validation (zod)
    template.ts        Template config; CLASSIC_TEMPLATE recreates the Canva design
    fonts.ts           Font loading + shared text metrics
    layout.ts          Pagination/layout → positioned draw items
    pdf.ts             Draws the layout into a real PDF
    exporter.ts        Browser download/print
    markup.ts          Teacher-friendly section markup + "Format existing content" parser
  components/          App shell, persona, UI kit, preview, memory review
  pages/               Dashboard, Lesson Planner, Editor, Library, Training Centre, settings
  lib/                 Supabase client, data layer, AI client, errors, drafts, file extraction
supabase/
  migrations/          Schema, indexes, RLS, storage buckets, retrieval SQL functions
  functions/           Edge Functions: generate-lesson, regenerate-section, propose-memory, ai-engine
    _shared/           Auth, rate limiting, retrieval, prompts, structured output, provider adapters
public/brand/          Original Mrs Sarra persona (unaltered) + scaled copies for icons
public/fonts/          Nunito and Fredoka (SIL Open Font Licence)
.github/workflows/     Pages deployment + optional Supabase deployment
tests/                 Edge-function pipeline tests
```

## Ownership

All code, templates, memories and documents belong to you. Data lives in your own Supabase project.
**Personal Settings → Full backup** exports everything as portable JSON. No credentials are committed: AI keys exist
only as Supabase secrets.
