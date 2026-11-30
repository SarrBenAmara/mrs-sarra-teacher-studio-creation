# Deploying to GitHub Pages

1. Create a GitHub repository, for example `mrs-sarra-teacher-studio`. It can be private if your plan supports Pages
   for private repositories; otherwise make it public. Only public-safe values are ever committed.
2. Push this project to the `main` branch:
   ```bash
   git init && git add . && git commit -m "Teacher Studio phase 1"
   git branch -M main
   git remote add origin https://github.com/USERNAME/mrs-sarra-teacher-studio.git
   git push -u origin main
   ```
3. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Go to **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

   These are public by design.
5. Push again, or run **Actions → Deploy to GitHub Pages → Run workflow**. The workflow:
   - type-checks the Edge Functions with Deno
   - checks the schema copy is in sync
   - type-checks the frontend and runs the tests
   - builds with `VITE_BASE_PATH=/<repo-name>/`
   - scans the bundle for leaked keys
   - deploys
6. Open `https://USERNAME.github.io/mrs-sarra-teacher-studio/`.
7. In Supabase **Authentication → URL Configuration**, add that URL as the Site URL and as a Redirect URL. Also add the
   origin to `ALLOWED_ORIGINS`.

## Why hash routes?
The app uses URLs like `…/#/lesson-planner`. GitHub Pages cannot rewrite deep links in a project sub-folder, so hash
routing guarantees that refreshing any page works without 404 errors.

## Custom domain (optional)
Add the domain in **Settings → Pages** and set `VITE_BASE_PATH=/` in the workflow `env`.

## Installing as an app
On a phone, tablet or computer, open the site and choose **Install** (Chrome or Edge) or **Share → Add to Home
Screen** (iPhone or iPad). The interface and fonts are cached. Drafts typed while offline are kept on the device and
can be saved once you are back online. AI generation requires an internet connection.
