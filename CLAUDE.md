# CLAUDE.md: Closet (personal stylist app)

## What this is
A mobile-first personal stylist app. Each account stores its own clothes and gets outfit picks from that private closet.
Full spec: docs/SPEC.md. Style rules: docs/STYLE_RULES.md. Seed closet: docs/seed/wardrobe.json.

## Stack (locked, do not change without asking)
- Next.js 14+ App Router, TypeScript (strict), Tailwind CSS
- Supabase: Postgres for data, Storage bucket `clothes` for photos
- `@supabase/supabase-js` as the only DB client
- AI (vision + suggestions), picked with `AI_PROVIDER`:
  - `claude` (default): `@anthropic-ai/sdk` for the Claude API
  - `groq`, `openrouter` or `openai-compatible`: any OpenAI-style chat API over plain `fetch` (no extra SDK). Taher uses Groq's free tier.
- `zod` for validating API input and AI JSON output
- `lucide-react` for icons
- Deploy: Vercel. Repo: GitHub.

Allowed extra deps without asking: none. Ask first for anything else.

## Env vars (.env.example lists names only)
```
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=      # server only, never sent to the browser
AI_PROVIDER=                    # claude (default) | groq | openrouter | openai-compatible
AI_API_KEY=                     # key for groq/openrouter/openai-compatible
AI_MODEL=                       # e.g. qwen/qwen3.8-27b on Groq; read from env, don't hardcode
AI_BASE_URL=                    # only for openai-compatible (groq/openrouter have built-in URLs)
ANTHROPIC_API_KEY=              # when AI_PROVIDER=claude; AI features turn off without a key
ANTHROPIC_MODEL=                # e.g. the current Claude Sonnet model id; read from env, don't hardcode
SESSION_SECRET=                 # signs the login cookie
CRON_SECRET=                    # protects the scheduled account cleanup endpoint
SEED_USER_ID=                   # optional: account id for the sample wardrobe seed script
```

## Rules
- Accounts use Supabase Auth email/password. Email verification and password reset are intentionally off in v1.
- All DB and Storage access happens in server code (route handlers / server actions) with the service role key. The browser never talks to Supabase directly. Since service-role access bypasses RLS, every query and write must explicitly scope records by the authenticated `user_id`.
- Login uses a signed httpOnly cookie bound to the Supabase user UUID; the proxy protects every route except sign-in and sign-up.
- Every user's items, occasions, outfit history, fit checks, and photos must remain private from every other account. New photos use account-specific Storage paths.
- Style preferences and default occasion/weather are stored on the user's profile. Validate default occasions and avoided item IDs against that same user's data before saving.
- Outfit preferences affect the pure outfit engine; avoid-listed items/types are excluded. The "Choose for me" action shows the top pick but must not log it as worn without an explicit user action.
- "Not this" feedback is stored separately from worn history and is scoped to the user's occasion and weather. It can softly influence matching recommendations and AI choices, but never overrides outfit rules.
- Explain AI photo transfers where users invoke Auto-tag or Rate my fit. "Choose for me" may send closet item details and bounded, recent outfit feedback to AI, but never photos. Users can delete saved fit-check photos and results.
- Email/password changes require reauthentication with the current password. Email updates take effect immediately in v1, which has no email verification.
- Account deletion has a 30-day grace period; signing in again cancels it. Vercel Cron permanently deletes expired accounts and their photos.
- `supabase/migrations/20261130180000_multi_user_accounts.sql` adds nullable ownership columns and RLS without assigning legacy rows. Do not apply it to the existing Supabase project until a complete database + Storage backup is available and a safe owner-specific backfill is ready.
- `supabase/migrations/20261130190000_closet_preferences.sql` adds profile preference/default columns. Apply database migrations manually; app code does not run live SQL.
- `supabase/migrations/20261130213000_outfit_rejections.sql` adds private per-user feedback for "Not this" actions. Apply database migrations manually; app code does not run live SQL.
- Mobile-first. Test every screen at 390px. Tap targets at least 44px.
- Light and dark mode via Tailwind `dark:` following the system setting.
- The outfit engine lives in `lib/engine/` as pure TypeScript functions with no I/O, so it can be unit tested. Use Node's built-in test runner (`node --test`); Vitest only if I approve it.
- AI calls live in `lib/ai/` (provider switch in `lib/ai/client.ts`). Every AI response must be requested as JSON and parsed with zod. On a parse failure, retry once, then show a friendly error.
- Images: resize on the client to max 1280px JPEG before upload to keep Storage small.
- Keep components small. No component library. Tailwind only.
- Copy tone: casual, short, plain English. Example: "Best pick", "In wash", "Wore it".

## Folder layout
```
app/                 routes (login, closet, closet/[id], add, outfits, rate, history, settings)
app/api/             route handlers
components/          UI pieces
lib/engine/          outfit scoring (pure)
lib/ai/              Claude API calls + zod schemas
lib/db/              Supabase queries
supabase/schema.sql  tables + seed loader
docs/                spec, rules, wardrobe
```

## Commands
- `npm run dev`, `npm run build`, `npm run lint`, `npm test`
