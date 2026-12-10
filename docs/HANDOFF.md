# Project Handoff — Sameer Travels STFMS (Client Demo Showcase)

**Last Updated:** 2026-12-11 (Milestone D2 Complete)  
**Active Milestone Order:** `D0 -> D1 -> D2 -> D3 -> D4 -> D5 -> D7 -> D8` *(D6 deferred; schema tables kept, Preview pill used for illustrative fee figures per `07_DESIGN_NOTES.md`)*

---

## Done
- **D0 & D1 (Foundation + Core API):** Prisma 31-table schema (`@db.Timestamptz(3)` + `@db.Date` IST), Neon DB, Auth (`login`, `otp/request`, `otp/verify`, `demo-login`, atomic `refresh`, `logout`, `me`), `UsersModule`, `GeofencesModule`, `AttendanceModule` (`check-in`, `check-out`, `verify`, `bulk-verify`, `manual`), `FilesModule` (`LocalDiskStorageService` + HMAC `timingSafeEqual` + traversal guard).
- **D2 — Seed Update (Pune, per Owner Decision in `REVIEW.md` Round 5):**
  - Updated `apps/api/prisma/seed.ts` (idempotent, verified twice on Neon):
    - Branches: `Pune East`, `Pune West` (`MH12AB*` plates, Pune coordinates `~18.52, 73.86`, `06:30–14:30` shift).
    - 10 Schools (5 per branch) with exact bus distribution `(3,3,2,2,2,2,2,2,1,1 = 20)` and 1 driver per route: `Anuj School`, `Silver Oak Academy`, `Pune Central School`, `Lotus Valley School`, `Sunrise Public School`, `Greenfield Academy`, `Vidya Niketan`, `Horizon International`, `Sharda Vidya Mandir`, `Little Steps School`.
    - 40 Indian staff including `Ravi Sharma` (Driver #1), `Imran Khan`, `Mahesh Verma`.
    - Document alerts seeded relative to IST date: `Ravi Sharma` license overdue (`-5d`), `MH12AB1230` insurance (`+3d`), `Imran Khan` license (`+7d`), `MH12AB1231` insurance (`+14d`), `Mahesh Verma` license (`+22d`), `MH12AB1232` fitness (`+90d`).
    - 25 days of attendance history + today's `PENDING`/`APPROVED`/`REJECTED` rows + 2 approved leaves today; `0` students seeded.
- **D2 — Backend APIs (`apps/api/src/modules/`):**
  - `GET /api/v1/branches` (`BranchesController`): branch list scoped by role.
  - `GET /api/v1/dashboard/summary` (`DashboardModule`): role & branch-scoped (`assertBranchAccess`) KPIs (`staffPresentToday`, `staffTotal`, `pendingVerifications`, `leavesToday`, `docsExpiring30d`), school cards (`busCount`, `staffCount`), and resolved `documentAlerts`. No fee data.
  - `GET /api/v1/schools`, `GET /api/v1/schools/:id/overview` (`SchoolsModule`): branch-scoped (`assertBranchAccess` on both list filter & entity lookup), returning routes, buses, and assigned staff.
  - Added unit tests (`schools.service.spec.ts`, `dashboard.service.spec.ts`) verifying `403 FORBIDDEN_BRANCH` on cross-branch queries/entities.
- **D2 — Admin Web (`apps/web/`):**
  - Next.js 14 App Router + Tailwind + CSS variables matching `07_DESIGN_NOTES.md` tokens (`#1d4ed8` primary, `#eaf0ff` soft, `#f8fafc` bg, `#ffffff` surface, `#e2e8f0` border, `#0f172a` text, `#64748b` muted, success/warning/danger chips).
  - Self-hosted `@fontsource/inter` + `@fontsource/noto-sans-devanagari` (`line-height: 1.5`) so English, Hindi (`hi`), and Marathi (`mr`) render crisply offline and online.
  - `next-intl` wired from day 1 (`messages/en.json`, `hi.json`, `mr.json`), `STFMS_LOCALE` cookie, `EN | हिं | मरा` switcher on Login and Admin top bar, IST dates, `en-IN` numbers/currency, localized status chips & API error banners, zero hardcoded UI strings.
  - Screens:
    - **W0 Login (`/login`):** Email/password form + Quick Demo Login buttons (`Main Admin`, `Branch Admin`, `Supervisor`, `Driver`).
    - **W1 Shell & Dashboard (`/`):** 240px sidebar (`OPERATIONS` & `FLEET & SETTINGS`), Supervisor role hides Dashboard/Schools/Payroll/Settings and lands on `/attendance`; 72px top bar with search, role-aware branch switcher, language switcher, logout; 5 KPI cards + 10 clickable school cards + 344px Document Alerts panel.
    - **W2 School Detail (`/schools`, `/schools/[id]`):** Overview, Routes, Buses, Staff tabs (live API) + Students & Fees (`Preview` tab).
    - **W3 Attendance Verification (`/attendance`):** IST date & status filters, signed selfie thumbnails, enlarge modal (selfie + GPS coordinates + device ID + server IST time), bulk approve, reject with mandatory reason modal, manual attendance modal.
    - **W10 Settings (`/settings`):** Geofences list, interactive coordinate pin pad + lat/lng + radius slider (`20m–500m`), create/update geofence.
    - **Staff Directory (`/employees`):** Live paginated `GET /users` table.

---

## How to Run
```powershell
# Terminal 1: Start API (port 3001, connects to Neon)
npm run dev:api

# Terminal 2: Start Web (port 3000)
npm run dev:web
```
- Admin Web: `http://localhost:3000/login` (use Quick Demo Login buttons)
- API Health: `http://localhost:3001/health`
- Swagger UI: `http://localhost:3001/api/docs`

---

## Test Output (Real)
Executed after final D2 edits:

```text
> npm run typecheck
  @stfms/api tsc --noEmit (exit code 0)
  @stfms/web tsc --noEmit (exit code 0)

> npm run lint
  @stfms/api eslint "src/**/*.ts" "prisma/**/*.ts" (exit code 0)
  @stfms/web next lint: ✔ No ESLint warnings or errors (exit code 0)

> npm test (apps/api jest)
  Test Suites: 15 passed, 15 total
  Tests:       53 passed, 53 total
  (Includes new schools.service.spec.ts & dashboard.service.spec.ts)

> npm run build
  @stfms/api nest build (exit code 0)
  @stfms/web next build: ✓ Compiled successfully, Generating static pages (15/15) (exit code 0)

> npm run seed (run twice sequentially against Neon)
  Run 1: Seed completed: 2 branches (Pune East/West), 10 schools, 20 buses/routes, 40 staff, 6 docs, 1-month attendance + today queue (D6 skipped).
  Run 2: Seed completed: 2 branches (Pune East/West), 10 schools, 20 buses/routes, 40 staff, 6 docs, 1-month attendance + today queue (D6 skipped).
```

---

## Stubbed / Preview
- **Illustrative Preview Data (`apps/web/src/lib/preview-data.ts`):** `Pending fees` KPI and school card `Due` figures are static illustrative values marked with the `Preview` pill (`07_DESIGN_NOTES.md`).
- **Sidebar Preview / Upcoming Pages:** `/buses`, `/students-fees`, `/reports` (marked `Preview`), `/leaves` (D4), `/payroll` (D5), `/staff` (D3 PWA placeholder), and `Add school` / W10 policies block.
- `StubFaceVerificationService` (`SKIPPED`), `StubMessageProvider` (console stub).

---

## Open Questions
- None blocking **D3**.

---

## Next Milestone
- **D3: Staff PWA (`/staff`, mobile-first)** (Wait for `"D3 go"` confirmation before starting)
  - Follow `07_DESIGN_NOTES.md` M1–M7 (`M1 Login`, `M2 OTP 123456`, `M3 Home`, `M4 Selfie` via `getUserMedia`, `M5 Submitted`, `M6 Errors`, `M7 History`, `M11 Me` with `EN | हिं | मरा` switcher).
  - `56px` primary buttons, `54px` bottom nav (`Home`, `Leaves`, `Salary`, `Me`), `navigator.geolocation` live distance, PWA `manifest.webmanifest`, friendly camera/GPS error messages, and end-to-end verification from `/staff` into `/attendance`.
