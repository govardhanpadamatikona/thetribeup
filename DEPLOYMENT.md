# TribeUp deployment on Vercel

TribeUp can run on Vercel as one deployment: the Vite/React frontend is served as static files and the Express API runs as a Vercel Node.js function. PostgreSQL, Supabase Auth/realtime, Cloudinary uploads, and Resend remain managed external services.

## 1. Import the repository

- Import `govardhanpadamatikona/thetribeup` into Vercel.
- Select the `feat/vercel-serverless` branch for this test deployment. Merge it into `main` only after the preview deployment has passed the checks below.
- Framework preset: Vite.
- Root directory: repository root.
- Build command: `npm run build`.
- Output directory: `dist/public`.
- Install command: `npm ci`.

The `api/[...path].ts` function handles the Express API. The Vercel rewrite keeps non-API routes on the React single-page app.

## 2. Environment variables

Add these in Vercel → Project → Settings → Environment Variables. Add secrets directly in Vercel; do not paste them into chat, the frontend, or GitHub.

Required:
- `NODE_ENV=production`
- `DATABASE_URL`: PostgreSQL connection string. For Supabase, use the connection pooler string recommended for serverless applications.
- `SESSION_SECRET`: random secret with at least 16 characters.
- `SUPABASE_URL`: Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase service-role key. Never prefix it with `VITE_`.
- `VITE_SUPABASE_URL`: same Supabase project URL, used by the browser client.
- `VITE_SUPABASE_ANON_KEY`: Supabase publishable/anon key, safe for browser use.
- `CRON_SECRET`: a separate random secret of at least 16 characters, used to protect the scheduled reminder endpoint.

Recommended for production features:
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: all three are required for persistent image uploads. Without them, Vercel returns a clear 503 for uploads rather than writing to temporary local storage.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`: email delivery.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: payments and webhook verification.
- `ADMIN_USER_ID`: only if the existing admin configuration requires it.
- `ALLOWED_ORIGINS`: comma-separated allowed browser origins if you later use cross-origin API access. Same-origin Vercel API calls are preferred.

Set variables for the Preview environment first. Add the same values to Production after the preview is verified. Never expose server secrets through `VITE_*` variables.

## 3. Database

- Confirm the database is reachable using the configured `DATABASE_URL`.
- Use the provider's serverless/pooler connection string and check its connection limit.
- Do not run `npm run db:push` against production until the existing schema and migration history have been reviewed and backed up.
- This deployment intentionally does not run seed scripts or data reconciliation at function startup. Run any required one-time data preparation separately after reviewing the target database.

## 4. Uploads and scheduled reminders

- Configure all three Cloudinary variables before testing `POST /api/upload`. Vercel's local filesystem is temporary and must not be used for permanent user images.
- The daily event reminder is scheduled for 09:00 India time (03:30 UTC) through Vercel Cron.
- The cron endpoint is `GET /api/cron/event-reminders` and requires `Authorization: Bearer <CRON_SECRET>`. Vercel supplies this header from the project's `CRON_SECRET` environment variable.

## 5. Verification checklist

After the preview deployment:
1. Open `/api/health`; expected response: `{"ok":true}`.
2. Open the homepage and refresh nested routes such as `/explore` and `/event/<id>`.
3. Test Supabase login, logout, refresh while logged in, and password reset.
4. Test public club/event browsing, joining a club, RSVP, and notifications.
5. Test image upload after Cloudinary is configured.
6. Test Razorpay in test mode, including order creation, payment verification, and webhook delivery.
7. Check Vercel Function Logs for API errors and confirm the scheduled cron invocation is listed in Vercel.

The repository CI checks TypeScript and production compilation. They do not prove that external credentials, live database access, browser cookies, payments, uploads, or scheduled jobs work. Do not switch the production domain until these flows have been tested.
