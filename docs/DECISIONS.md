# Architecture & Implementation Decisions (DECISIONS.md)

This file records design choices made during implementation where specs leave defaults open or require explicit tradeoffs.

---

## 1. IST-Based Attendance Dates
- **Decision:** `attendance.date` (stored as PostgreSQL `DATE` via `@db.Date`) is derived from the server's UTC timestamp converted to **IST (`Asia/Kolkata`, UTC+05:30)** calendar date (`YYYY-MM-DD`).
- **Why:** Buses operate on Indian Standard Time; a 05:30 IST check-in is `00:00 UTC` (and a 00:15 IST punch or shift edge near UTC midnight must not shift onto the previous UTC day). All timestamp columns (`check_in_at`, `check_out_at`, `verified_at`, `created_at`) remain stored in **UTC (`TIMESTAMPTZ`)**, and IST conversion is used for date bucketing, shift comparisons, and UI formatting.

## 2. Int vs BigInt for Money (`*_paise`)
- **Decision:** Individual monetary columns (`monthly_salary_paise`, `overtime_rate_paise`, `amount_paise`, `gross_paise`, `overtime_paise`, `advance_paise`, `deduction_paise`, `net_paise`, `total_paise`, `paid_paise`, `cost_paise`) use PostgreSQL 32-bit signed `INT4` (`Int` in Prisma, max `2,147,483,647` paise ≈ **₹2.14 Crore** per single record).
- **Why:**
  - Single-record amounts (driver/staff monthly salary, bus fuel/maintenance, student fee plan/installment) are far below ₹2.14 Crore.
  - `Int` serializes natively in JavaScript `JSON.stringify`, NestJS DTOs, OpenAPI/Swagger schemas, and Prisma without custom `BigInt` JSON replacers or string coercion across API/Web/Flutter.
  - Aggregate sums across branches/schools (dashboard KPIs, payroll totals, fee summaries) are summed safely in SQL/TypeScript (`number` up to `Number.MAX_SAFE_INTEGER` ≈ ₹90 lakh crore).
  - If any future enterprise contract exceeds ₹2.14 Crore per row, individual columns can be migrated to `BigInt`.

## 3. Selfie Retention & Cleanup Policy (M9)
- **Decision:** Configurable `SELFIE_RETENTION_DAYS` environment variable (default `180` days).
- **Implementation:** In M9, a daily BullMQ `selfie-retention-cleanup` job deletes selfie objects older than `SELFIE_RETENTION_DAYS` from private S3/MinIO storage and sets `check_in_selfie_key` / `check_out_selfie_key` to `NULL` while preserving the attendance row and audit log history.

## 4. Demo Policy Defaults (PRD Section 12)
- **Salary divisor:** `monthly_salary_paise / 30` (integer division/rounding in paise).
- **PF / ESI / Night allowance:** `0` in demo v1 (extensible via `salary_adjustments` in `payroll_items`).
- **Leave policy:** 12 paid leaves/year (`1/month` accrual), minimum 1 day advance notice for staff self-application, default weekly off = Sunday (`0`).
- **Fee plans:** Configurable `MONTHLY`, `TERM`, or `ONE_TIME`; late fee = `0` in demo v1.
- **Pluggable Providers (Demo):**
  - `FaceVerificationService` returns `SKIPPED`.
  - `MessageProvider` logs SMS payloads via `SmsProvider` in dev and keeps `WhatsAppProvider` as a stub.
  - `StorageService` supports MinIO/S3-compatible private bucket with signed URLs (5-minute TTL).

## 5. Health & Swagger Route Scoping
- **Decision:** Business API routes are prefixed with `/api/v1`, while `GET /health` and Swagger UI (`/api/docs`) are excluded from `/api/v1` and marked `@Public()` so infrastructure health checks and API docs match `04_SYSTEM_DESIGN.md` and `05_AGENT_GUIDE.md`.

## 6. Client Demo Showcase Simplifications (`06_DEMO_SCOPE.md`)
- **Schema Audit (31/31 tables):** Verified all 31 tables in `04_SYSTEM_DESIGN.md` exist in `apps/api/prisma/schema.prisma` (previous M0 summary mistakenly stated 28). Added `check_in_idem_key`, `check_out_idem_key` (unique DB idempotency keys), and `check_out_accuracy_m` on `attendance` so idempotency works without Redis.
- **No Redis/BullMQ hard dependency:** `GET /health` checks PostgreSQL only and returns `status: "ok"` when the database is reachable, without requiring Redis. Reminders/scheduled tasks will use manual triggers + optional `@nestjs/schedule` cron.
- **Demo Login (`DEMO_MODE`):** Controlled by `DEMO_MODE=true` (disabled when `false`). Staff login accepts fixed OTP `123456`; device binding logs the device ID on first login without blocking in demo mode.
- **Staff PWA instead of Flutter:** `apps/web` serves both Admin Desktop UI and `/staff` mobile-first PWA; `apps/mobile` remains an empty placeholder for the production phase.

## 7. Scope Overrides (D6 Deferred + Multilingual + Mobile UI Rules)
- **D6 deferred, UI hidden, tables kept:**
  - Milestone D6 (students, fees, Razorpay, reminders) is skipped for the initial demo showcase.
  - Database schema (`students`, `fee_plans`, `student_fee_installments`, `payments`, `reminders`) and existing migrations are kept untouched so D6 can be enabled later without destructive migrations.
  - Seed script skips seeding students/fees.
  - Web UI hides Students/Fees tabs, "Pending Fees" KPI, and school card "Due" amounts.
  - Active milestone order: **D0, D1, D2, D3, D4, D5, D7, D8**.
- **Multilingual from day 1 (`en`, `hi`, `mr`):**
  - Web & Staff PWA use `next-intl` with `messages/en.json`, `messages/hi.json`, `messages/mr.json` and zero hardcoded UI text.
  - Language switcher present in Admin top bar and Staff PWA Login + Home.
  - Typography: `Noto Sans Devanagari` loaded for clean Hindi/Marathi rendering.
  - Formatting: dates in IST (`Asia/Kolkata`), currency/numbers in `en-IN`.
  - Status chips localized in all 3 languages with consistent colors (green = approved/active, amber = pending, red = rejected/late/uncovered).
  - Translation priority: Staff PWA translated first, then Admin Panel.
- **UI Ergonomics & Localization Rules:**
  - Clean and simple layouts across Admin & Mobile PWA.
  - Mobile (`/staff`): minimum `56px` tap targets, one task per screen (`ek screen pe ek kaam`), both icon + text labels on actions/tabs.
  - Admin Web: sidebar + table-first layout, minimal color palette, larger readable typography (`bada font`).
  - Empty states and error messages localized across all 3 languages (`en`, `hi`, `mr`).

## 8. Auth, Proxy & Payroll-Lock Notes (D1 Review Round 3)
- **Access token deactivation window (`15m`):** JWT access tokens carry `role` and `branchId` for `JWT_ACCESS_TTL` (`15m`) without hitting the database on every request. If a user is deactivated mid-window, access expires within 15 minutes and `refresh()` immediately blocks token rotation (`isActive` / `deletedAt` checked). Acceptable for demo.
- **Reverse proxy rate limiting (`TRUST_PROXY=1`):** Express `app.set('trust proxy', 1)` is enabled via `TRUST_PROXY` env var so per-IP login throttling uses `X-Forwarded-For` behind Render/Vercel proxies. (Set `TRUST_PROXY=1` in D8 deploy env.)
- **`// TODO(D5)` Locked payroll guard:** `AttendanceService.createManual()` must reject manual edits once payroll for that month/branch is `LOCKED` (to be wired in **D5** when `PayrollRun` exists).

## 9. Pune Seed & Preview Strategy (D2 / 07_DESIGN_NOTES.md)
- **City is Pune (owner decision in `REVIEW.md` Round 5):** Branches remain `Pune East` and `Pune West`, plates `MH12AB*`, coordinates around `18.52, 73.86`, and shift `06:30–14:30` (so `<4h` `HALF_DAY` is not triggered). Figma's Indore/MP 09/07:00-09:30 labels were placeholders.
- **School/bus distribution:** 10 schools (5 per branch) with `3,3,2,2,2,2,2,2,1,1 = 20` buses and 1 driver per route.
- **Preview-only Fee/Fleet placeholders:** `apps/web/src/lib/preview-data.ts` holds illustrative Pending Fees KPI and per-school Due amounts (`Preview` pill + `"Illustrative data for this preview"`) with zero student rows in Neon DB.


