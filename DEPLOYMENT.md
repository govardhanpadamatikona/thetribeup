# TribeUp production deployment

TribeUp is a full-stack application. Deploy the Vite/React client and the Express API as separate services, and use one managed PostgreSQL database.

## 1. Frontend (Vercel)

- Import this GitHub repository into Vercel.
- Framework preset: Vite.
- Root directory: repository root.
- Build command: `npm run build`.
- Output directory: `dist/public`.
- Add these Vercel environment variables for Production (and Preview if required):
  - `VITE_SUPABASE_URL`: Supabase project URL.
  - `VITE_SUPABASE_ANON_KEY`: Supabase publishable/anon key. Never use the service-role key in the browser.
- The existing client currently calls API endpoints using same-origin paths such as `/api/auth/user`. The current SPA rewrite sends all paths to `/index.html`; it does not proxy API calls to an external server. Do not consider the application fully connected until the frontend API paths are routed to the deployed Express backend (for example through a same-origin Vercel rewrite) or the client is updated to use a configured API base URL.

## 2. Backend (Render, Railway, Cloud Run, etc.)

- Use the repository root as the service root.
- Build command: `npm ci && npm run build`.
- Start command: `npm run start`.
- Use Node.js 20 (the repository's `.nvmrc` specifies 20.20.0).
- Configure:
  - `NODE_ENV=production`
  - `PORT` (provided by the host)
  - `DATABASE_URL`: PostgreSQL connection string.
  - `SESSION_SECRET`: a random secret with at least 16 characters.
  - `SUPABASE_URL`: Supabase project URL.
  - `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase service-role key. Never add this to Vercel's `VITE_*` variables or commit it.
  - `ALLOWED_ORIGINS`: comma-separated exact browser origins, e.g. `https://your-frontend.vercel.app,https://your-domain.example`.
  - `APP_URL`: public frontend URL used in email links.
- Optional integrations:
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
  - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `ADMIN_USER_ID`
- Use HTTPS for both services. Production authentication cookies are HttpOnly, Secure and cross-site (`SameSite=None`); browser privacy settings and domain configuration can still affect third-party cookies. A same-origin API proxy is preferable where possible.
- Set the Razorpay webhook URL to `https://YOUR_BACKEND_HOST/api/payments/webhook` and configure the same webhook secret in the backend environment.

## 3. Database and migrations

- Provision a persistent PostgreSQL database (Supabase Postgres is supported).
- Verify `DATABASE_URL` is the correct database connection string and password. The checked-in `server.log` contains an earlier PostgreSQL authentication failure; that log does not prove the current credentials are still invalid.
- Review the SQL migrations against the target database before applying them. Back up production data first.
- The app's server-side database layer uses Drizzle/PostgreSQL. The browser Supabase client is separately used for Supabase Auth and realtime notifications.
- Do not run schema push or migrations against production until the current database schema and migration history have been reconciled.

## 4. Persistent uploads and scheduled jobs

- Configure all three Cloudinary variables for durable image uploads. Without them, the server writes files to local disk, which is usually ephemeral on managed hosts.
- The reminder scheduler uses in-process `node-cron`. Run the backend as an always-on service or move the reminder task to a managed scheduler/cron service. Sleeping/free web services cannot guarantee the daily reminder runs.

## 5. Health checks and verification

- Backend health endpoint: `GET /api/health` (expected JSON: `{ "ok": true }`).
- Confirm frontend API requests reach the backend, not the Vercel SPA fallback.
- Test signup/login/logout, page refresh while logged in, password reset, public club/event browsing, authenticated RSVP, image upload, notifications, and (in Razorpay test mode) order creation, payment verification and webhook delivery.
- Test mobile, tablet and desktop layouts in a browser. CI checks TypeScript and production compilation; it does not test live external services or browser flows.
