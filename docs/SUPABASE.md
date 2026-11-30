# Supabase setup

The free tier is sufficient.

## 1. Create the project
1. Sign in at <https://supabase.com>, then click **New project**. Choose a region close to Tunisia, for example
   Frankfurt (eu-central-1), and a strong database password.
2. Open **Project Settings → API** and copy:
   - the **Project URL**, which becomes `VITE_SUPABASE_URL`
   - the **anon public** key, which becomes `VITE_SUPABASE_ANON_KEY`

   Never copy the `service_role` key into the frontend.

## 2. Create the database
Choose **one** of these options:
- **SQL editor (simplest).** Open **SQL Editor → New query**, paste the whole of
  `supabase/migrations/20261130000001_init.sql`, and click **Run**.
- **CLI.** Install the [Supabase CLI](https://supabase.com/docs/guides/cli), then run:
  ```bash
  supabase login
  supabase link --project-ref YOUR_PROJECT_REF
  supabase db push
  ```

## 3. Lock down authentication (single owner)
1. Go to **Authentication → Sign In / Providers → Email**. Keep Email enabled and **turn off "Allow new users to sign up"**.
2. Go to **Authentication → Users → Add user → Create new user**. Enter Mrs Sarra's email and a strong password, and
   tick *Auto confirm*.
3. Go to **Authentication → URL Configuration**:
   - **Site URL** is your Pages URL, for example `https://USERNAME.github.io/mrs-sarra-teacher-studio/`
   - **Redirect URLs** must include that URL and `http://localhost:5173`. Password reset depends on this.

## 4. Deploy the Edge Functions
```bash
supabase functions deploy generate-lesson
supabase functions deploy regenerate-section
supabase functions deploy propose-memory
supabase functions deploy ai-engine
```

## 5. Set the secrets
```bash
supabase secrets set GEMINI_API_KEY=your-gemini-key
supabase secrets set OWNER_EMAIL=sarra@example.com
supabase secrets set ALLOWED_ORIGINS=https://USERNAME.github.io,http://localhost:5173
# optional: supabase secrets set GEMINI_DEFAULT_MODEL=gemini-3.5-flash
```

- `OWNER_EMAIL` (recommended) blocks every other account from the AI functions, even if one were created by mistake.
- `ALLOWED_ORIGINS` restricts browser calls to your site.
- `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically.

## 6. Optional: deploy from GitHub
`.github/workflows/supabase.yml` runs `db push` and `functions deploy` when triggered manually. Add these repository
**secrets** first:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_PASSWORD`

## Backups
Supabase's free tier does not include point-in-time recovery. Use **Personal Settings → Full backup** regularly. It
downloads every table you own as JSON.
