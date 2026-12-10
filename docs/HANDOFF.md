# Project Handoff — Sameer Travels STFMS (Client Demo Showcase)

**Last Updated:** 2026-12-11 (Milestone D1 Complete)  
**Active Milestone Order:** `D0 -> D1 -> D2 -> D3 -> D4 -> D5 -> D7 -> D8` *(D6 deferred; schema tables kept, UI hidden)*

---

## Done
- **D0 (Foundation):** Monorepo, 31-table Prisma schema (`@db.Timestamptz(3)` timestamps + `@db.Date` IST dates), Neon migration `20261210200640_init`, idempotent students-free seed (`47` users, `10` schools, `20` buses/routes), `GET /health` (PostgreSQL-only), Swagger (`/api/docs`), `AllExceptionsFilter` (`{ code, message, details }`), `AuditService`, `env.validation.ts`.
- **D1 (Core API):**
  - **Auth & RBAC (`apps/api/src/modules/auth/` & `common/guards/`):**
    - Wired real JWT verification in `JwtAuthGuard` + `@Roles()` + fail-closed `BranchScopeGuard` + `assertBranchAccess()` entity helper.
    - `POST /api/v1/auth/login` (Admin/Supervisor email + argon2 password; identical `INVALID_CREDENTIALS` on bad email or password; throttled 5/min/IP).
    - `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify` (staff phone + fixed `123456` OTP; impossible when `DEMO_MODE=false`; logs & records `deviceId` non-blocking in demo mode; throttled 5/min/IP).
    - `POST /api/v1/auth/demo-login` (quick demo login by role; `DEMO_MODE=true` only).
    - `POST /api/v1/auth/refresh` (SHA-256 hashed tokens in `refresh_tokens`, rotated on use) & `POST /api/v1/auth/logout` (revokes token).
    - `GET /api/v1/auth/me` (profile, geofences, shift, active bus/route assignment).
  - **Storage & Signed Files (`LocalDiskStorageService` & `FilesController`):**
    - `LocalDiskStorageService` with strict path-traversal rejection, HMAC-SHA256 `(key, exp)` signing using `SIGNED_URL_SECRET`, and `crypto.timingSafeEqual` verification.
    - `GET /api/v1/files/signed` serves private local uploads with short-lived expiry.
    - `CommonModule` switches between `LocalDiskStorageService` (`STORAGE_DRIVER=local`) and `S3StorageService` (`STORAGE_DRIVER=s3`).
  - **Users (`apps/api/src/modules/users/`):**
    - `GET /api/v1/users` (paginated, branch-scoped), `GET /api/v1/users/:id` (`assertBranchAccess`), `POST /api/v1/users/:id/device/approve` (`assertBranchAccess` + audit log).
  - **Geofences (`apps/api/src/modules/geofences/`):**
    - Pure `haversineDistanceMeters()` helper.
    - `GET /geofences`, `GET /geofences/my`, `POST /geofences`, `PATCH /geofences/:id`, `DELETE /geofences/:id`, `POST /users/:id/geofences` (entity-level `assertBranchAccess` + audit logs).
  - **Attendance (`apps/api/src/modules/attendance/`):**
    - `POST /attendance/check-in` & `POST /attendance/check-out` (multipart selfie: JPEG/PNG/WEBP, `<= 5 MB`; DB idempotency via `checkInIdemKey`/`checkOutIdemKey`; device logging; `mock_flag` block; GPS accuracy `<= 50m`; server Haversine geofence check; server UTC -> IST date; Prisma `P2002` -> `409 ALREADY_CHECKED_IN`; 30-min `LATE` grace & `< 4h` `HALF_DAY` rules; audit logs).
    - `GET /attendance/today`, `GET /attendance/me`, `GET /attendance` (with short-lived signed selfie URLs).
    - `POST /attendance/:id/verify`, `POST /attendance/bulk-verify` (loads ALL IDs and validates `assertBranchAccess()` on EVERY ID **before** updating any row inside a single `$transaction` + audit logs), `POST /attendance/manual` (`assertBranchAccess()` + mandatory reason + audit log).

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
- **`npm run typecheck`** (`tsc --noEmit`): passed (0 errors).
- **`npm run lint`** (`eslint "src/**/*.ts" "prisma/**/*.ts"`): passed (0 errors).
- **`npm run build`** (`nest build`): passed (`apps/api/dist/main.js`).
- **`npm test`** (`jest`): **12/12 test suites passed, 41/41 tests passed**:
  - `src/config/env.validation.spec.ts`
  - `src/modules/attendance/attendance-rules.util.spec.ts` (30m LATE & 4h HALF_DAY exact boundary tests)
  - `src/common/utils/date.util.spec.ts`
  - `src/common/filters/all-exceptions.filter.spec.ts`
  - `src/modules/geofences/haversine.util.spec.ts`
  - `src/modules/attendance/attendance.service.spec.ts` (outside radius 500m, mock GPS, low accuracy, MIME/5MB limits, P2002->409, cross-branch verify/bulk-verify/manual 403)
  - `src/modules/users/users.service.spec.ts`
  - `src/modules/geofences/geofences.service.spec.ts`
  - `src/common/providers/local-disk-storage.service.spec.ts` (path traversal, HMAC + `timingSafeEqual`, expiry)
  - `src/common/guards/guards.spec.ts` (fail-closed `BranchScopeGuard`, JWT verify, role 403, `assertBranchAccess`)
  - `src/modules/auth/auth.service.spec.ts` (`DEMO_MODE=false` blocks, identical login error, hashed/rotated refresh tokens, non-blocking device log)
  - `src/modules/health/health.controller.spec.ts`
- **Live API Smoke Check (against Neon):**
  - `POST /api/v1/auth/demo-login` (`MAIN_ADMIN`) -> `200`, `owner@sameertravels.in`
  - `GET /api/v1/users?limit=2` -> `200`, `total: 47`
  - `POST /api/v1/auth/otp/verify` (`+919811001000`, `123456`) -> `200`, rate-limit `5/min`, device logged
  - `GET /api/v1/attendance/today` -> `200`, `geofences: 1`, `bus: MH12AB1230`

---

## Stubbed / Preview
- `StubFaceVerificationService`: returns `SKIPPED` (face match deferred to production).
- `StubMessageProvider`: masked console stub (`reminders` deferred with D6).
- `apps/web` (Admin Web + `/staff` multilingual PWA `en/hi/mr`): not yet built (starts in **D2** / **D3**).
- Note: `smoke-dev-1` device row was created for Driver 1 (`+919811001000`) during the live smoke check in Neon.

---

## Open Questions
- None blocking **D2**.

---

## Next Milestone
- **D2: Admin Web Shell + Attendance Verification** (Wait for `"D2 go"` confirmation before starting)
  - Next.js 14 (`apps/web`) with Tailwind, `shadcn/ui`, `next-intl` (`en`, `hi`, `mr`, `Noto Sans Devanagari`, `en-IN`, IST), language switcher in top bar, sidebar + table-first layout.
  - Login page with quick demo buttons, Main Dashboard (`W1` — hiding D6 "Pending Fees" KPI & school "Due"), School Detail (`W2` — hiding Students/Fees tabs), Attendance Verification (`W4` — signed selfie thumbnails, enlarge modal + map pin, bulk approve, reject with reason), Geofence settings (`W9`).
