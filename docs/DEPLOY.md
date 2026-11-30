# Deployment checklist

## Status: not ready for public deployment

The owner reports that the initial multi-user migration and legacy owner backfill were applied to the existing Supabase project. This has not been independently verified. Recent app changes are local and uncommitted; check whether the profile-preferences, outfit-plans, and outfit-rejections migrations have been applied. Do not make the site public until database ownership, backup/restore, account deletion, and two-account isolation have been verified.

## 1. Back up the existing Supabase project

Before any further live migration:

1. Make a complete Postgres backup, including schema and all rows.
2. Back up the private `clothes` Storage bucket separately; a database export does not contain image files.
3. Verify that both backups can be restored or that the required legacy records and images can be recovered.
4. Keep the backup private and record the time and project it belongs to.

The app's JSON export is not a full backup: it omits fit-check rows and does not contain the image files. No live migration or backfill is authorized by this checklist.

## 2. Prepare account ownership

1. Confirm the `clothes` bucket is private.
2. Review existing Storage and database policies before changing them.
3. After the backup is verified, check migration status and apply any missing feature migrations in order: `supabase/migrations/20261130190000_closet_preferences.sql`, `supabase/migrations/20261130200000_outfit_plans.sql`, then `supabase/migrations/20261130213000_outfit_rejections.sql`.
4. Do not rerun the already-reported ownership migration or legacy backfill.
5. Test with two separate accounts. Confirm that neither account can read, update, delete, import, export, or sign photo URLs for the other's records.

The original ownership migration intentionally adds nullable ownership columns and does not assign existing data. The seed script is for adding sample items to an already-created account; it is not a legacy-data migration.

## 3. Complete launch requirements

- Test the agreed 30-day account deletion grace period, including cancellation when the owner signs in again and Vercel Cron cleanup.
- Verify account recovery/support procedures. Email verification and password reset are intentionally not part of v1, so understand the account lockout consequences before launch.
- Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`.
- Check every screen at 390px and test signup, sign-in, sign-out, closet edits, photos, AI features, import/export, and account isolation.
- Review AI provider data handling and usage limits. AI is currently configured with no per-user quota.

## 4. Configure Vercel

1. Import the repository into Vercel.
2. Add environment variables in Vercel's project settings; use the existing Supabase project only:

   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `SESSION_SECRET` (new random value, at least 16 characters)
   - `CRON_SECRET` (separate random value for scheduled account cleanup)
   - `AI_PROVIDER`, `AI_API_KEY`, and `AI_MODEL`, if enabling an OpenAI-compatible provider
   - `AI_BASE_URL` only for `openai-compatible`
   - `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` only for Claude

3. Deploy a private preview and complete all tests before production.
4. Confirm the production environment contains no `APP_PASSWORD`; sign-in is per-account.
5. Confirm the scheduled `/api/cron/cleanup-accounts` job is active.
6. After launch, rotate `SESSION_SECRET` to invalidate all app sessions if needed.

## 5. Final launch check

- [ ] Existing closet data belongs to the intended owner account.
- [ ] Two-account isolation tests pass for database records and photos.
- [ ] The bucket is private and signed photo URLs expire.
- [ ] Signup age confirmation is visible and account deletion works as specified.
- [ ] Build, lint, type-check, tests, and mobile checks pass.
- [ ] Backups and a tested restore procedure are available.
- [ ] AI provider, privacy, and cost settings are understood.
