# Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Login says **Not configured** | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are missing. Add them to `.env.local` (local) or the repository Variables (Pages), then rebuild. |
| "Incorrect email or password" | Check the user exists under **Authentication → Users** and is confirmed. |
| The password reset link opens the wrong site | Add the Pages URL to **Authentication → URL Configuration → Redirect URLs**. |
| "The AI provider has no API key yet" | Run `supabase secrets set GEMINI_API_KEY=...`, then wait about 30 s. |
| "API key was rejected" | The key was revoked or mistyped. Create a new one in AI Studio and set the secret again. |
| "Quota exceeded" | Gemini free-tier limits were reached. Wait, or enable billing in Google AI Studio. |
| "Hourly AI request limit" | Raise the limit in **AI Engine Settings**. |
| "Model not found" | The model was retired. Pick one from the live list in **AI Engine Settings**. |
| "did not match the lesson structure" | The model returned invalid JSON twice. Retry; for very long lessons choose less detail or a stronger model. Nothing was saved. |
| CORS error in the browser console | The site origin is missing from `ALLOWED_ORIGINS`. Set it, or unset it to allow all. |
| "not authorised to use Teacher Studio" | The signed-in email differs from the `OWNER_EMAIL` secret. |
| "Unexpected server error" from a function | Check **Edge Functions → Logs** in Supabase. Make sure all four functions are deployed. |
| Blank page on GitHub Pages | Pages source must be **GitHub Actions**. The build must use `VITE_BASE_PATH=/<repo>/`; the workflow sets this. |
| Old version still showing after deploy | The PWA updates automatically on the next load. Reload once, or close and reopen the installed app. |
| PDF text in preview and PDF differs | Should never happen. Both use the same layout. Clear the cache so the fonts reload, then open an issue with the document JSON. |
| A PDF upload says "no selectable text" | It is a scanned book. Upload page screenshots (PNG/JPG) instead; Gemini reads images directly. |
| "Unsaved changes found on this device" | A previous save failed or you edited offline. Choose **Restore**, then **Save**. |
