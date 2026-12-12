# WishHour

An INR birthday spotlight booking app built with Next.js App Router, TypeScript, Tailwind, Framer Motion, Supabase, Razorpay and Resend. The landing page and playable demo work without provider credentials. Account, checkout and moderation use real services.

## Demo checkout

Demo checkout is the default. It uses the regular slot calendar, price quote and ten-minute hold. Confirming a demo booking creates the spotlight without charging money or creating a payment record. Guest tips are disabled. Demo bookings remain labelled in the dashboard and admin. To enable live collection later, configure the merchant keys and webhook, set `NEXT_PUBLIC_PAYMENT_MODE=razorpay` and rebuild. Review upcoming demo reservations before switching modes.

## Local setup

1. Use Node.js 22.18 or newer. From this folder run `npm ci` and copy `.env.example` to `.env.local`.
2. Create a Supabase project. Run each SQL file in `supabase/migrations` in filename order using the SQL editor. The migrations create the Postgres tables, transactional RPCs, policies and a private image bucket. Use a fresh database or track applied migrations.
3. Enable email login in Supabase Auth. Set the site URL to the app origin and allow its `/auth/callback` URL for sign-in links. The linked local preview uses `http://127.0.0.1:3210`. Configure custom SMTP for public signups. A custom email template can also include `{{ .Token }}` for code entry.
4. Supply the environment variables below. Use test-mode Razorpay keys and enable automatic capture. Register a publicly reachable HTTPS webhook at `/api/webhook` for `payment.captured`, `refund.processed` and `refund.failed`. Set the signing secret independently of the API key secret.
5. Verify a domain in Resend and configure a sender on that domain. For local job processing, call `GET /api/jobs` periodically with `Authorization: Bearer <CRON_SECRET>`. This sends booking/reminder emails, expires holds and processes refunds.
6. Run `npm run dev` and open [localhost:3000](http://localhost:3000). Try [/demo](http://localhost:3000/demo) without signing in. To grant admin access after signing up, run the following once as a database operator.

```sql
update public.users set is_admin=true where id = '<your-auth-user-uuid>';
```

### Environment

| Variable | Value |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Public anon or publishable key |
| SUPABASE_SERVICE_ROLE_KEY | Server-only secret with service role access |
| RAZORPAY_KEY_ID | Test or live checkout ID |
| RAZORPAY_KEY_SECRET | Server-side Razorpay API secret |
| RAZORPAY_WEBHOOK_SECRET | Razorpay webhook HMAC secret |
| RESEND_API_KEY | Server-side email API key |
| EMAIL_FROM | Verified sender, e.g. WishHour <hello@your-domain.example> |
| SITE_URL | Canonical origin without trailing slash |
| CRON_SECRET | Strong random bearer secret for Vercel Cron |

## How bookings work

The calendar starts on the current IST date. Each booking starts on an IST hour and lasts a custom number of whole minutes, with a one-hour base. The MVP accepts durations through seven days and starts within one year. UTC instants are stored as Postgres timestamptz. Quotes sum each minute's IST rate, including weekend and peak surcharges, then round once to paise and add fixed add-ons. Initial base ₹499/hour, weekend +₹100/hour, peak +₹50/hour from 18:00 to 23:00 IST. Administrators can change these values.

A database transaction expires stale holds, checks the displayed quote and reserves the full interval. A partial unique index protects the starting slot and a GiST exclusion constraint protects every overlapping minute. Touching endpoints are allowed. A ten-minute hold can be retried from My bookings. Closing Razorpay Checkout never confirms a slot. The verified raw-body webhook records the provider payment ID and checks order, amount, currency, expiry and booking state atomically. A late capture enters the refund queue. Retried deliveries of an already-recorded capture are idempotent.

Buyer edits close two hours before start. Last-minute slots remain bookable with a default spotlight and guest contributions, and the calendar explains this before checkout. Names, ages and messages share a moderated revision. Photos and guest wishes have individual review records. An approved guest photo also requires an approved parent wish. Uploaded images are compressed in the browser, validated and re-encoded server-side, then stored privately. Only the server issues short-lived signed image URLs.

The playback API sends a countdown before the start and omits the slideshow payload until the server-authorized interval opens. The client interpolates countdowns using a monotonic timer and refreshes at phase boundaries. The live link becomes a thank-you and read-only memory for seven days, or indefinitely with the memory add-on. The separate contribution token allows guest wishes before the end. A tip after submission is voluntary and independent of moderation. Royal is the premium theme. The opt-in homepage feature exposes the approved live link during the booked interval.

## Project layout

```text
app/page.tsx                  Landing page and calendar
app/book, checkout, dashboard Booking and payment status screens
app/login                     Email OTP sign-in
app/edit, wish                    Buyer and guest forms
app/live, memory, demo        Playback entry points
app/admin, terms              Moderation, settings and terms
app/api/[action]              Authenticated and token-scoped API handlers
app/api/webhook               Razorpay signature and event handling
app/api/jobs                  Scheduled email, expiry and refunds
components/                   Interactive calendar, editor, playback and admin
lib/                          Auth, pricing, payments, storage and access checks
public/                       Local artwork and original royalty-free audio
supabase/migrations/          Database schema, RPCs, RLS and storage setup
```

## Deploy on Vercel

Import the repository, select the Next.js preset and install with the committed lockfile. Configure the environment for the intended deployment, set SITE_URL to its HTTPS origin, apply the SQL to the matching Supabase project and update Supabase Auth and the Razorpay webhook URL. Keep test and live credentials and databases separate. Deploy on a Vercel plan supporting the included minute cron, or schedule the authenticated job endpoint externally and remove the Vercel cron declaration. Verify email delivery from a real recipient. Supabase Realtime Broadcast must be enabled for the project. Send only the live URL to viewers, and only the wish URL to contributors.

## Verification

Run the SQL files in `supabase/tests` on a disposable migrated database to exercise interval exclusion, capture replay, cancellation, late payments and RPC permissions. Run `npm run typecheck` and `npm run build`. Before accepting live payments, use provider test mode and two separate buyer sessions:

- Pay for the same interval from two sessions. Only one active hold may exist, including when the intervals start at different hours but overlap.
- Compare a quote crossing 18:00, 23:00 or midnight with the amount in the Razorpay order. Replay a captured webhook, then deliver a capture after expiry and verify the refund queue.
- Check that the buyer and guest URLs differ, pending text/photos are absent from playback, and editing approved text requires another moderation decision.
- Change the viewer device clock, verify the countdown payload contains no uploaded photos, then check the live and memory transitions and the seven-day cutoff.
- Open two viewers, send reactions, submit a report and verify it reaches the admin. Cancel an eligible booking and verify the provider refund and job delivery records.

## Limitations and next steps

- Video uploads are deferred. Mobile browsers require a tap to play music. Two original tracks ship locally. Admins can enable or disable them. Expanding the catalogue requires adding a reviewed track and its licence in code.
- A private link is a bearer link. Anyone receiving a forwarded link can access its permitted view. Feature buyers explicitly opt into public discovery. Signed photo URLs can outlive an access change by up to one minute.
- Memory expiry stops public access. Stored objects and account records require a separate retention/deletion policy before public launch. Review terms, support contacts, privacy disclosures and escalation procedures for the actual operating business.
- Moderation is manual. Staff the queue before selling time-sensitive slots. Add operational monitoring for pending reviews, failed webhooks, refunds and mail, plus reconciliation against the provider dashboard.
- Serverless IP throttling targets Vercel's trusted forwarded header. Local requests share a bucket. Adapt this for another host. Standard payment-method availability depends on the Razorpay account.
- Test with merchant credentials, a configured database and a verified sender before production. No provider account or deployment is provisioned by this repository.

## Reference and integration notes

The reference site's public demos and guest-access flow informed WishHour's playable preview and contribution link. WishHour uses its own artwork, layout, music and timed booking model. [WishHappyBday examples](https://www.wishhappybdayto.me/) · [Birthday-card walkthrough](https://www.wishhappybdayto.me/blog/create-free-online-birthday-card-with-photos-and-music)

The webhook uses the original request body and an HMAC-SHA256 signature. [Razorpay verification](https://razorpay.com/docs/webhooks/validate-test/)

Storage uses a private bucket and server-mediated signed URLs. [Supabase access control](https://supabase.com/docs/guides/storage/security/access-control)

Email jobs call the Resend API with a verified-domain sender. [Resend setup](https://resend.com/docs/send-with-nextjs)

