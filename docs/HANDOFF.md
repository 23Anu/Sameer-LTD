# Project Handoff — Sameer Travels STFMS (Client Demo Showcase)

**Last Updated:** 2026-12-11 (Milestone D0)  
**Active Milestone Order:** `D0 -> D1 -> D2 -> D3 -> D4 -> D5 -> D7 -> D8` *(D6 deferred; schema tables kept, UI hidden)*

---

## Done
- **Monorepo & Config:** Initialized npm workspaces monorepo (`apps/api`, `packages/*`), `.prettierrc`, ESLint, `tsconfig.json` (`strict: true`), `.env.example`, and `.gitignore` (ignores `.env`, `apps/api/.env`, `apps/web/.env*`, `node_modules`, `dist`, `.next`, `uploads/`).
- **Documentation (`docs/`):**
  - Spec files copied: `01_PRD.md` through `05_AGENT_GUIDE.md` plus `06_DEMO_SCOPE.md`.
  - `DECISIONS.md`: Documented IST-based `attendance.date`, `Int` vs `BigInt` paise choice, `SELFIE_RETENTION_DAYS=180` cleanup plan, Redis removal, DB unique idempotency keys, D6 deferral (`"D6 deferred, UI hidden, tables kept."`), multilingual `next-intl` (`en`, `hi`, `mr` + `Noto Sans Devanagari` + `en-IN`), and mobile `56px` tap target rule.
- **Database & Prisma (`apps/api/prisma/`):**
  - `schema.prisma`: All 31 tables from `04_SYSTEM_DESIGN.md`, plus `check_in_idem_key`, `check_out_idem_key`, and `check_out_accuracy_m` on `attendance`.
  - Initial migration `20261206190746_init` applied cleanly on Neon PostgreSQL.
  - Idempotent `seed.ts` updated per D6 deferral: seeds `2` branches, `2` leave policies, `2` shifts, `1` `MAIN_ADMIN`, `2` `BRANCH_ADMIN`, `4` `SUPERVISOR`, `10` schools + `10` geofences, `20` buses + `20` routes, and `40` staff (`20` drivers, `15` conductors, `5` attendants) with profiles, leave balances, shifts, and assignments. Students/fees are skipped.
- **NestJS API Foundation (`apps/api/src/`):**
  - Global `ConfigModule` (Zod validation), `LoggerModule` (`nestjs-pino` with PII redaction), `ThrottlerModule`, `Helmet`, `CORS`, `ValidationPipe`, `AllExceptionsFilter` (`{ code, message, details }`), `/api/v1` prefix (excluding `/health`), and Swagger UI at `/api/docs`.
  - Global guards skeleton: `JwtAuthGuard`, `RolesGuard`, `BranchScopeGuard`, plus `@Public()`, `@Roles()`, `@CurrentUser()`.
  - `PrismaModule`, `AuditModule` (`audit_logs`), `HealthModule` (`GET /health` checks PostgreSQL only — no Redis dependency), and pluggable interfaces (`StorageService`, `FaceVerificationService`, `MessageProvider`).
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
- **`npm test`** (`jest`): **4/4 test suites passed, 10/10 tests passed**:
  - `src/common/utils/date.util.spec.ts`
  - `src/common/filters/all-exceptions.filter.spec.ts`
  - `src/common/guards/guards.spec.ts`
  - `src/modules/health/health.controller.spec.ts`
- **`npm run seed`** (updated D6-skipped seed against Neon): exited 0 (`Seed completed: 2 branches, 10 schools, 20 buses/routes, 40 staff (D6 skipped).`).
- **Live `/health` & Swagger** (verified in D0 against Neon):
  - `GET /health` -> `200`, `{"status":"ok","service":"stfms-api","demoMode":true,"timezone":"Asia/Kolkata",...,"checks":{"database":"up"}}`
  - `GET /api/docs` & `GET /api/docs-json` -> `200`

---

## Stubbed / Preview
- `JwtAuthGuard`: skeleton enforces `@Public()` and Bearer presence; real JWT signing/verification + demo login arrives in **D1**.
- `StubFaceVerificationService`: returns `SKIPPED` (face match deferred to production).
- `StubMessageProvider`: logs masked recipient only; `reminders` table deferred with **D6**.
- `LocalDiskStorageService`: not yet implemented (will be added in **D1** alongside `S3StorageService`).
- `apps/web` (Admin Web + `/staff` multilingual PWA): starts in **D2** / **D3**.

---

## Open Questions
1. **UI Rule C completion:** In your latest scope message, item `C. UI rules: clean aur simple. Mobile pe min 56px buttons, ek` appeared cut off after `ek`. Please share the remaining requirement for rule C before D2/D3.
2. **Pre-override seeded `students` rows in Neon:** The initial D0 seed run before D6 deferral inserted 300 sample rows into `students`. They are harmless while D6 UI is hidden — let us know if you want `TRUNCATE students` run on Neon or left as-is.
3. **Production demo secrets:** Before D8 deployment (Vercel / Render / Cloudflare R2), we will need production `JWT_SECRET`, `JWT_REFRESH_SECRET`, and R2 credentials.

---

## Next Milestone
- **D1: Core API for the demo** (Wait for user confirmation before starting)
  - Demo login (`email + password` for admin/supervisor; `phone + 123456` for staff when `DEMO_MODE=true`), JWT + refresh rotation, device logging (non-blocking in demo mode), users read endpoints.
  - `LocalDiskStorageService` + signed URL endpoint for private selfies.
  - Geofence APIs + full check-in / check-out flow (Haversine, IST date, server time, accuracy `<= 50m`, mock flag check, DB idempotency key, duplicate check, `PENDING` status).
  - Verification endpoints: approve, reject (with reason), bulk-verify, manual attendance with reason + audit logs.
  - Unit tests: Haversine, late/half-day rules, geofence rejection, branch-scope 403.
