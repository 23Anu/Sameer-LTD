# Project Handoff — Sameer Travels STFMS (Client Demo Showcase)

**Last Updated:** 2026-12-11 (Milestone D0 — Post-Review Fixes Complete)  
**Active Milestone Order:** `D0 -> D1 -> D2 -> D3 -> D4 -> D5 -> D7 -> D8` *(D6 deferred; schema tables kept, UI hidden)*

---

## Done
- **Monorepo & Config:** Initialized npm workspaces monorepo (`apps/api`, `packages/*`), `.prettierrc`, ESLint, `tsconfig.json` (`strict: true`), `.env.example`, and `.gitignore` (ignores `.env`, `apps/api/.env`, `apps/web/.env*`, `node_modules`, `dist`, `.next`, `uploads/`).
- **Documentation (`docs/`):**
  - Spec files: `01_PRD.md` through `06_DEMO_SCOPE.md`.
  - `DECISIONS.md`: Documented IST-based `attendance.date`, `TIMESTAMPTZ(3)` UTC timestamps, `Int` vs `BigInt` paise choice, `SELFIE_RETENTION_DAYS=180` cleanup plan, Redis removal, DB unique idempotency keys, D6 deferral (`"D6 deferred, UI hidden, tables kept."`), multilingual `next-intl` (`en`, `hi`, `mr` + `Noto Sans Devanagari` + `en-IN`), and full UI rules (mobile `56px` buttons, one task per screen, icon + text, sidebar + table-first admin, localized empty/error states).
- **Database & Prisma (`apps/api/prisma/`):**
  - `schema.prisma`: All 31 tables from `04_SYSTEM_DESIGN.md`, `check_in_idem_key`, `check_out_idem_key`, `check_out_accuracy_m` on `attendance`, and explicit `@db.Timestamptz(3)` on all non-date `DateTime` columns.
  - Reset Neon demo DB and regenerated clean initial migration `20261210200640_init` using `TIMESTAMPTZ(3)`.
  - Idempotent `seed.ts` (D6 students/fees omitted): seeds `2` branches, `2` leave policies, `2` shifts, `1` `MAIN_ADMIN`, `2` `BRANCH_ADMIN`, `4` `SUPERVISOR`, `10` schools + `10` geofences, `20` buses + `20` routes, and `40` staff (`20` drivers, `15` conductors, `5` attendants). Confirmed `students = 0` on Neon.
- **NestJS API Foundation & Security Hardening (`apps/api/src/`):**
  - `env.validation.ts`: Required `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `SIGNED_URL_SECRET` in `NODE_ENV=production` (no insecure defaults in prod, fail on boot); fixed Zod `DEMO_MODE` / `S3_FORCE_PATH_STYLE` boolean parsing (`undefined => true`, `'false' => false`); added `assertDemoModeEnabled()`.
  - Global guards (`JwtAuthGuard`, `RolesGuard`, fail-closed `BranchScopeGuard` throwing `401` when `user` is absent on protected routes) + `assertBranchAccess()` helper for D1 entity-scoped services.
  - `LoggerModule` (`nestjs-pino` with PII redaction), `ThrottlerModule`, `Helmet`, `CORS`, `ValidationPipe`, `AllExceptionsFilter`, `/api/v1` prefix (excluding `/health`), Swagger UI (`/api/docs`), `PrismaModule`, `AuditModule`, `HealthModule` (`GET /health` PostgreSQL-only), and pluggable service interfaces.
  - `apps/mobile/README.md` placeholder (Flutter deferred to production phase).

---

## How to Run
```powershell
# 1. Install dependencies (if not already installed)
npm install

# 2. Configure .env and apps/api/.env from .env.example with Neon DATABASE_URL
Copy-Item .env.example .env
Copy-Item .env apps/api/.env

# 3. Generate Prisma client, apply migrations, and seed demo data
npm run prisma:generate
npm --workspace=apps/api exec -- prisma migrate dev
npm run seed

# 4. Start API
npm run dev:api
```
- Health endpoint: `GET http://localhost:3001/health`
- Swagger UI: `http://localhost:3001/api/docs`

---

## Test Output (Real)
- **`npm run typecheck`** (`tsc --noEmit`): passed (0 errors).
- **`npm run lint`** (`eslint "src/**/*.ts" "prisma/**/*.ts"`): passed (0 errors).
- **`npm run build`** (`nest build`): passed (`apps/api/dist/main.js`).
- **`npm test`** (`jest`): **5/5 test suites passed, 16/16 tests passed**:
  - `src/common/utils/date.util.spec.ts`
  - `src/common/filters/all-exceptions.filter.spec.ts`
  - `src/modules/health/health.controller.spec.ts`
  - `src/config/env.validation.spec.ts`
  - `src/common/guards/guards.spec.ts`
- **Neon Migration & Idempotent Seed (run twice after reset):**
  - Migration `20261210200640_init` applied cleanly (`TIMESTAMPTZ(3)` verified).
  - Run 1 & Run 2 exited 0 (`Seed completed: 2 branches, 10 schools, 20 buses/routes, 40 staff (D6 skipped).`).
  - Verified Neon DB counts: `{"students":0,"users":47,"schools":10,"buses":20}`.

---

## Stubbed / Preview
- `JwtAuthGuard`: skeleton enforces `@Public()` and Bearer presence; real JWT signing/verification + demo login arrives in **D1**.
- `StubFaceVerificationService`: returns `SKIPPED` (face match deferred to production).
- `StubMessageProvider`: logs masked recipient only; `reminders` table deferred with **D6**.
- `LocalDiskStorageService`: not yet implemented (will be added in **D1** alongside `S3StorageService`).
- `apps/web` (Admin Web + `/staff` multilingual PWA): starts in **D2** / **D3**.

---

## Open Questions
- None blocking **D1**. (Rule C finalized in `DECISIONS.md`; Neon `students` table reset to `0`; production secrets deferred to **D8**.)

---

## Next Milestone
- **D1: Core API for the demo** (Wait for user confirmation before starting)
  - Demo login (`email + password` for admin/supervisor; `phone + 123456` only when `DEMO_MODE=true`; strict login rate limits), JWT + hashed/rotating refresh tokens, non-blocking device logging, users read endpoints.
  - `LocalDiskStorageService` + HMAC-signed URL verification (`timingSafeEqual`, path-traversal guard) + selfie MIME/size (`<= 5 MB`) validation.
  - Geofence APIs + full check-in / check-out flow per `docs/04` section 5.1 (server Haversine, accuracy `<= 50m`, mock flag, server time, `P2002` -> `409 ALREADY_CHECKED_IN`, DB idempotency key, `PENDING` status).
  - Verification endpoints: approve, reject (with reason), single-transaction bulk-verify, manual attendance with reason, entity-level `assertBranchAccess()`, and audit logs on each.
  - Unit tests: Haversine, late (30 min boundary) / half-day (4h boundary), outside-radius/mock/low-accuracy/duplicate rejections, wrong role, and Branch A supervisor vs Branch B entity ID (`403`).
