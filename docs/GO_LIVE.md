# Yumlly in production (free tier)

| Piece | Where |
|---|---|
| API | Render web service `yumlly-api`: https://yumlly-api.onrender.com (Singapore, free) |
| Database and photos | Supabase project `yumlly` (ref `zkhozxaslgogcwjmszeu`, Singapore, free) |
| Code | github.com/alphido15640-dot/yumlly, branch `live` (public). Every push redeploys Render. |
| Food AI | Google Gemini (`gemini-3.8-flash`) |
| App | `dist\Yumlly-0.4.0.apk`, already pointing at the Render address |

## Secrets (entered by you, in Render only)

1. Supabase: https://supabase.com/dashboard/project/zkhozxaslgogcwjmszeu
   - Project Settings → Database → **Reset database password**. Use letters and numbers only, and save it.
   - **Connect** button → **Session pooler** connection string (port 5432). Replace `[YOUR-PASSWORD]`.
2. Render: https://dashboard.render.com/web/srv-dc5ifrijnfac73db63u0 → **Environment**
   - `DATABASE_URL` = the connection string
   - `GEMINI_API_KEY` = your key from https://aistudio.google.com
   - **Save, rebuild, and deploy**
3. Check https://yumlly-api.onrender.com/health shows `"aiProvider":"gemini"`.

The server creates its tables on first start, with row level security on, so Supabase's public API can't read them.

## Free-tier behaviour
- Render sleeps after 15 idle minutes; the next request takes up to about a minute. Streak reminders only run while it is awake.
- Supabase pauses after 7 idle days (restore from its dashboard). 500 MB, photos included.
- Gemini's free tier has request limits, and Google may use free-tier content to improve its products.
- Demo accounts are never seeded into the hosted database.

## Not set up yet
- Android push (Firebase project, `google-services.json`, FCM key in Expo)
- Password reset emails
- Privacy policy page and a Play Store release signed with your own key
