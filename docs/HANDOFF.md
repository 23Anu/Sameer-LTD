# Project Handoff — Sameer Travels STFMS (Client Demo Showcase)

**Last Updated:** 2026-12-11 (Milestone D1 — Post Review Round 3 Fixes Complete)  
**Active Milestone Order:** `D0 -> D1 -> D2 -> D3 -> D4 -> D5 -> D7 -> D8` *(D6 deferred; schema tables kept, UI hidden)*

---

## Done
- **D0 (Foundation):** Monorepo, 31-table Prisma schema (`@db.Timestamptz(3)` timestamps + `@db.Date` IST dates), Neon migration `20261210200640_init`, idempotent students-free seed (`47` users, `10` schools, `20` buses/routes), `GET /health` (PostgreSQL-only), Swagger (`/api/docs`), `AllExceptionsFilter` (`{ code, message, details }`), `AuditService`, `env.validation.ts`.
- **D1 (Core API + Review Round 3 Fixes):**
  - **BLOCKER 1 Fixed (`PunchAttendanceDto.mock_flag`):** Changed `@Transform` to read raw `obj.mock_flag` before `enableImplicitConversion` turns `'false'` into `true`. Tested with `main.ts` `ValidationPipe` options (`'false' => false`, `'true' => true`, `'maybe'` rejected) plus happy-path inside-geofence check-in test.
  - **MUST FIX 2 (Self-Approval Blocked):** Added `assertNotSelfAttendanceAction()` blocking `actor.id === targetUserId` for all roles below `MAIN_ADMIN` in `verify`, `bulkVerify` (checked for EVERY ID before updating any row), and `createManual`.
  - **MUST FIX 3 (Check-Out After Approval/Rejection):** `checkOut()` blocks punches on `REJECTED` rows (`409 ATTENDANCE_REJECTED`), and resets `APPROVED` -> `PENDING` (clearing `verifiedBy`, `verifiedAt`, `rejectReason`) with an `ATTENDANCE_VERIFICATION_RESET` audit log.
  - **MUST FIX 4 (`createManual` Hardening):** Rejects future IST dates (`422 FUTURE_DATE_NOT_ALLOWED`), enforces `@MinLength(10)` on `reason`, and adds `// TODO(D5)` guard note in `attendance.service.ts` and `DECISIONS.md` for locked payroll months.
  - **MUST FIX 5 (Trust Proxy):** Enabled `app.set('trust proxy', 1)` via `TRUST_PROXY=1` in `main.ts`, `env.validation.ts`, and `.env.example` so per-IP throttling uses proxy headers on Render/Vercel.
  - **SHOULD FIX (All 4 Applied):**
    - Magic-byte verification for selfies (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WEBP `RIFF....WEBP`) + deletes uploaded file if DB write fails.
    - Atomic `refresh()` token rotation (`updateMany({ where: { id, revokedAt: null } })` failing on `count === 0`).
    - Distinct `ATTENDANCE_ALREADY_EXISTS` (`409`) when a non-check-in row (leave/manual) already exists for today.
    - Documented `15m` access-token deactivation window in `DECISIONS.md`.
  - **Core Modules:** `AuthModule` (`login`, `otp/request`, `otp/verify`, `demo-login`, `refresh`, `logout`, `me`), `UsersModule` (`GET /users`, `GET /users/:id`, `POST /users/:id/device/approve`), `GeofencesModule` (`haversineDistanceMeters`, CRUD, `POST /users/:id/geofences`), `AttendanceModule`, `FilesModule` (`LocalDiskStorageService` + HMAC `timingSafeEqual` + traversal guard).

---

## How to Run
```powershell
# 1. Start API (connects to Neon via .env / apps/api/.env)
npm run dev:api

# 2. Run checks & unit tests
npm run typecheck
npm run lint
npm test
npm run build
```
- Health check: `GET http://localhost:3001/health`
- Swagger UI: `http://localhost:3001/api/docs`

---

## Test Output (Real)
Executed after final D1 Round 3 edits:

```text
> @stfms/api@0.1.0 typecheck
> tsc --noEmit
(exit code 0)

> @stfms/api@0.1.0 lint
> eslint "src/**/*.ts" "prisma/**/*.ts"
(exit code 0)

> @stfms/api@0.1.0 test
> jest

PASS src/modules/attendance/attendance-rules.util.spec.ts
PASS src/common/utils/date.util.spec.ts
PASS src/modules/geofences/haversine.util.spec.ts
PASS src/common/filters/all-exceptions.filter.spec.ts
PASS src/modules/geofences/geofences.service.spec.ts
PASS src/common/providers/local-disk-storage.service.spec.ts
PASS src/modules/users/users.service.spec.ts
PASS src/common/guards/guards.spec.ts
PASS src/modules/health/health.controller.spec.ts
PASS src/config/env.validation.spec.ts
PASS src/modules/auth/auth.service.spec.ts
PASS src/modules/attendance/attendance.service.spec.ts
PASS src/modules/attendance/dto/attendance.dto.spec.ts

Test Suites: 13 passed, 13 total
Tests:       49 passed, 49 total
Snapshots:   0 total
Time:        124.885 s

> @stfms/api@0.1.0 build
> nest build
(exit code 0)
```

---

## Stubbed / Preview
- `StubFaceVerificationService`: returns `SKIPPED` (face match deferred to production).
- `StubMessageProvider`: masked console stub (`reminders` deferred with D6).
- `apps/web` (Admin Web + `/staff` multilingual PWA `en/hi/mr`): not yet built (starts in **D2** / **D3**).

---

## Open Questions
- None blocking **D2**.

---

## Next Milestone
- **D2: Admin Web Shell + Attendance Verification** (Wait for `"D2 go"` confirmation before starting)
  - Next.js 14 (`apps/web`) with Tailwind, `shadcn/ui`, `next-intl` (`en`, `hi`, `mr`, `Noto Sans Devanagari`, `en-IN`, IST), language switcher in top bar, sidebar + table-first layout, readable font, minimal palette, localized empty states & errors.
  - Login with quick demo buttons, Main Dashboard (`W1` — hiding D6 "Pending Fees" KPI & school "Due"), School Detail (`W2` — hiding Students/Fees tabs), Attendance Verification (`W4` — signed selfie thumbnails, enlarge modal + map pin, bulk approve, reject with reason), Geofence settings (`W9`).
