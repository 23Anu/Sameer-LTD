# Demo Scope & Overrides (06_DEMO_SCOPE.md)

CONTEXT CHANGE: We are now building a **CLIENT DEMO SHOWCASE**, not the full production system.
The goal is a live, impressive, clickable demo that the client and my team can see. My team will do the deep production build later. Read `docs/01` to `docs/05` for the full product vision, but THIS prompt overrides the milestone plan in `docs/05_AGENT_GUIDE.md`.

## PRINCIPLES
1. Demo-first: only build what appears in the 8-step demo script below. Make it look polished and work reliably.
2. Reuse the M0 work (NestJS API, Prisma schema, seed, guards, audit, pluggable services). Do not rewrite it.
3. Keep the real security rules where they matter for the demo: geofence, server time, and role checks are validated SERVER-SIDE. Money in integer paise. IST dates.
4. Anything that is only UI for the demo must be clearly labelled in the UI with a small "Preview" badge. Do not fake it silently.
5. Keep it simple: fewer moving parts, no Docker dependency required.

## SIMPLIFIED STACK (changes vs docs/02)
- Backend: keep the existing NestJS + Prisma API.
- Database: PostgreSQL via a hosted provider (Neon). Only `DATABASE_URL` needed in `.env`. Docker is optional.
- Redis/BullMQ: REMOVE as a hard dependency. OTP is replaced by demo login (see below). Idempotency uses a DB unique key. Reminders run via a manual "Send Reminder" endpoint plus an optional simple cron using `@nestjs/schedule`. `/health` must not fail if Redis is absent.
- File storage: keep the `StorageService` interface. Add a `LocalDiskStorageService` for local dev and use S3-compatible Cloudflare R2 for the deployed demo (config via env). Files must still be served via short-lived signed access, never public.
- Web: ONE Next.js 14 app (`apps/web`) containing both:
  (a) the Admin panel (desktop-first), and
  (b) the Staff app as a mobile-first PWA under `/staff` (installable, big buttons). It replaces Flutter for the demo. Use browser `getUserMedia` (live front camera only, no file upload) and `navigator.geolocation`. Flutter is deferred to the production phase; `apps/mobile` stays an empty placeholder.
- Note: camera and GPS in the browser require HTTPS, so the demo must be deployed (Vercel for web, Render/Railway for API) or tested on localhost.
- Payments: Razorpay TEST mode. WhatsApp/SMS: stub provider that writes to the reminders table and shows "sent" in the UI.

## DEMO LOGIN (replaces OTP)
- Admin/Supervisor: email + password.
- Staff: mobile number + fixed demo OTP `123456` (controlled by `DEMO_MODE=true` env flag; must be impossible when `DEMO_MODE=false`).
- Provide a login page with "Quick demo login" buttons for each role (Main Admin, Branch Admin, Supervisor, Driver) when `DEMO_MODE=true`.
- Keep JWT, `RolesGuard`, `BranchScopeGuard`.
- Device binding: record the device on first login but do NOT block in demo mode (log it).

## MILESTONES (build in this order, STOP after each and report)

### D0: Finish M0 properly (blocking)
- Diff `schema.prisma` against `docs/04_SYSTEM_DESIGN.md`. Report says 28 tables, spec has 31. List and fix any missing tables/columns.
- Point `DATABASE_URL` to Neon (or any Postgres), run `prisma migrate dev --name init` and `npm run seed`. Show real output.
- Make seed idempotent (run twice, show it works).
- Start API, show real `GET /health` and confirm Swagger loads.
- Make sure `.env` and `apps/api/.env` are gitignored. Commit.

### D1: Core API for the demo
- Auth (demo login + JWT + refresh), role and branch guards, users read endpoints.
- Geofence APIs and the full check-in/check-out flow from `docs/04` section 5.1 (distance via Haversine, server time, accuracy limit 50m, mock flag from client, duplicate guard, selfie stored, status PENDING).
- Verification: approve, reject (with reason), bulk-verify, manual attendance with reason. Audit logs on each.
- Unit tests: haversine, late/half-day rules, geofence rejection, branch-scope 403.
- Show test output.

### D2: Admin web shell + attendance verification
- Login with quick demo buttons, layout (sidebar, branch switcher for main admin), clean modern design (Tailwind + shadcn/ui).
- Main Dashboard (W1): KPI cards + the 10 school cards + alert feed (use real data where available).
- School Detail (W2): Overview with routes, buses, staff, fee summary tabs.
- Attendance Verification (W4): filters, selfie thumbnails via signed URLs, enlarge modal with map pin, bulk approve, reject with reason.
- Geofence settings (W9) with a map pin and radius slider.

### D3: Staff PWA (`/staff`, mobile-first)
- Login, Home (today's bus/route/shift card, live distance to geofence, button states: `OUTSIDE AREA` / `CHECK IN` / `CHECK OUT` / `DONE`), selfie capture page (live camera), history list with status chips.
- Add web manifest so it can be installed on a phone. Handle camera/GPS permission errors with friendly messages.
- Verify the end-to-end: staff check-in on phone -> appears in the admin verification queue.

### D4: Leave management
- Staff apply (min 1 day advance, overlap check, balance 12/yr, paid first then unpaid), supervisor approve/reject, main admin override.
- Approved leave creates attendance rows.
- Admin leave screen (W5) with Pending/Approved/Rejected tabs and Calendar view that flags routes with no available driver/conductor in red.
- Staff PWA: balance card, apply form, history.
- Unit tests for leave days, balance split, overlap, same-day rejection.

### D5: Payroll
- Run payroll for a month using the demo formula in `docs/01` (`paid_days`, `per_day = monthly/30`, in integer paise), advances/deductions, `DRAFT` and `LOCKED` states, per-day breakdown drawer, CSV export, salary slip PDF.
- Staff PWA salary screen showing the current month estimate and past slips.
- Unit tests for the payroll formula (mandatory).

### D6: Students, fees, Razorpay, reminders
- Students list (W3) with Paid/Pending/Partial/Overdue filter, class and route filters, student drawer with installments.
- Razorpay test-mode pay link/order + webhook with signature verification + idempotency, installment status updates, receipt PDF.
- "Send Reminder to Pending" button -> uses `MessageProvider` stub, writes `reminders` rows, shows a sent log in the UI. Label it "SMS/WhatsApp (stub)".
- Unit tests for fee status transitions.

### D7: Preview-only screens (UI + seed data, minimal logic)
- Buses list and Bus Detail (W8) with tabs: Overview, Documents, Fuel (with a mileage chart), Maintenance, Route & Staff. Show seeded data, expiry chips (green/amber/red), "Add" forms may be simple but must save to the DB if cheap, otherwise mark "Preview".
- Staff profile Documents tab (list + upload if cheap).
- Reports page with a few CSV exports if cheap.
- Show a small "Preview" badge on anything not fully wired, and list them in `docs/DECISIONS.md` under "Demo-only / not production".

### D8: Polish and deploy
- Expand seed: 10 schools, ~20 buses, ~40 staff, ~300 students, one month of attendance history (mix of approved/pending/rejected/late), a few pending leaves, one locked payroll month, mixed paid/pending/partial fees, a few expiring documents.
- Deploy: web on Vercel, API on Render or Railway, DB on Neon, storage on R2. Provide exact steps and the env vars needed.
- Write root `README.md`: local setup, deploy steps, demo credentials, and the 8-step demo script below.
- Run the full demo script end to end and report any failures.

## DEMO SCRIPT (final acceptance)
1. Main admin logs in -> dashboard with 10 schools.
2. Open a school -> routes, buses, staff, fee summary.
3. Staff on phone checks in inside geofence -> blocked when outside.
4. Supervisor verifies on the web.
5. Staff applies leave for tomorrow -> supervisor approves -> calendar shows route gap.
6. Admin runs payroll -> locks -> downloads salary slip.
7. Student pending fee -> Razorpay test payment -> status Paid.
8. Filter Pending students -> Send Reminder -> reminder log shows entries.

## RULES
- Work milestone by milestone. After each: lint + typecheck + tests, git commit, then report what was built, test output, how to run it, and what is stubbed or Preview. Then STOP and wait for my confirmation.
- Do not add features outside this scope. Do not build Flutter, live bus tracking, face match or the real WhatsApp API.
- If something is ambiguous, pick the simplest option, record it in `docs/DECISIONS.md`, and continue.
- Start with D0 only.
