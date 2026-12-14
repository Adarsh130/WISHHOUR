# WishHour

WishHour is being developed as an India-focused birthday spotlight booking app. A buyer books a one-hour slot, submits a manual UPI payment, and creates a moderated birthday page for its live hour and memory period.

## Current phase

Phase 3 provides an IST hourly calendar and server-side 20-minute slot holds. Payment confirmation and checkout are implemented in a later phase.

## Local setup

1. Use Node.js 22.18 or newer and run `npm ci`.
2. Copy `.env.example` to `.env.local` and set the Supabase URL, anon key and server-only service role key. Keep secrets out of browser code and Git.
3. Apply the migrations in `supabase/migrations` in filename order to a fresh Supabase project. If migrations `001`–`006` are already applied, apply `007_hourly_slot_booking.sql`.
4. Run `npm run dev` and open `http://localhost:3000`.

## Google OAuth setup

1. In Google Cloud Console, create or select an OAuth 2.0 Web application.
2. Add the Supabase callback URL from **Supabase Dashboard → Authentication → Providers → Google** as an authorized redirect URI.
3. Copy the Google Client ID and Client Secret into Supabase.
4. Enable the Google provider in Supabase.
5. Add `http://localhost:3000/auth/callback` and each Vercel production/staging callback origin to Supabase **Redirect URLs**.
6. Set `SITE_URL` to the canonical app origin.

## Phase 1 layout

```text
app/                         Existing App Router routes
components/                  Existing interactive components
lib/supabase/
  admin.ts                   Server-only service-role client
  browser.ts                 Typed browser client
  database.types.ts          Shared Supabase schema types
  server.ts                  Cookie-aware typed server client
supabase/migrations/         Ordered SQL migrations
supabase/tests/              SQL tests for a disposable database
```

The foundation migration adds profiles, slot blocking metadata, manual-payment fields, settings and audit-log storage; it also adds hourly-slot, payment and RLS rules. Timestamps use PostgreSQL `timestamptz` and are stored as instants (UTC).

## Booking foundation

The calendar lists the current IST date and following 29 days. Each reservation is exactly one hour and is held for 20 minutes. The database calculates the price from `booking_base_price_paise` and `weekend_multiplier` in `settings`; the default values are ₹499 and 1.25. Stale holds are excluded from availability and marked expired by the scheduled jobs endpoint.

## Validation

Run `npm run typecheck` and `npm run build`. Run the SQL files in `supabase/tests` only against a disposable migrated database.
