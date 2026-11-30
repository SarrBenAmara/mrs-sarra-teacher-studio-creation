# Gemini API configuration

1. Go to <https://aistudio.google.com/apikey>, sign in with a Google account, and click **Create API key**.
2. Store the key **only** as a Supabase secret:
   ```bash
   supabase secrets set GEMINI_API_KEY=AIza...
   ```
   Never put it in `.env`, the frontend, GitHub variables, or any committed file. The CI build fails if a Google-style
   key appears in the bundle.
3. In the app, open **AI Engine Settings**:
   - Google Gemini should show **Key …xxxx**. Only the last four characters are ever displayed.
   - Click **Test connection**.
   - Pick a model. The list is fetched live from Google for your key. The default is `gemini-3.5-flash`, a good
     balance of quality, speed and cost for lesson plans. Model names change over time, so choose a current *Flash*
     model from the list if the default is retired.
4. **Hourly request limit.** The server enforces this per account to prevent runaway usage. The default is 40.

## Quotas and costs
The free tier has per-minute and per-day limits. When they are hit, the app shows *"quota exceeded"* and keeps the
request so you can retry. Token usage per request is listed under **AI Engine Settings → Usage**. Check billing in
Google AI Studio. The app does not estimate costs because prices change.

## Privacy note
On Google's free tier, Google may use prompts to improve its products. Do not include student names or other
personal data in requests. The app never sends class profiles or student records to the AI. For stricter privacy,
enable billing (paid-tier data terms) or switch providers later.

## Switching provider later
Provider choice is stored in `user_settings`. Memories, templates and documents are provider-independent, so switching
never alters them. See `docs/ARCHITECTURE.md §7` for adding an adapter.
