# Tech Stack & Engineering Standards

## 1. Final Stack (decisions, not options)
| Layer | Choice | Why |
|---|---|---|
| Mobile (Staff) | **Flutter** (Android first) | One codebase, strong camera/location plugins, mock-location detection |
| Admin Web | **Next.js 14 (App Router) + TypeScript** | Fast dashboards, SSR, mature ecosystem |
| UI Kit (Web) | **Tailwind CSS + shadcn/ui + TanStack Table + Recharts** | Quick, consistent, accessible |
| Backend | **NestJS (Node 20, TypeScript)** | Modular, guards for RBAC, good for long-term structure |
| ORM | **Prisma** | Type-safe, migrations |
| Database | **PostgreSQL 16** (+ PostGIS optional later) | Relational data, strong consistency for payroll/fees |
| Cache/Queue | **Redis + BullMQ** | Reminders, payroll jobs, expiry alerts |
| File Storage | **S3-compatible** (AWS S3 / Cloudflare R2 / MinIO local) | Signed URLs for selfies and docs |
| Payments | **Razorpay** (test mode for demo) | UPI/cards/EMI, webhooks |
| Notifications | FCM push + SMS provider (MSG91/Twilio) | WhatsApp is a pluggable `MessageProvider` later |
| PDF | Puppeteer or `pdf-lib` | Salary slips, receipts |
| Auth | JWT (access 15m, refresh 7d) + OTP for staff | |
| API Style | REST + OpenAPI (Swagger) | Auto-generated docs, client SDKs |
| Validation | Zod / class-validator | |
| Infra (demo) | Docker Compose local; deploy on Railway/Render/AWS Lightsail | |
| CI | GitHub Actions: lint, test, build | |
| Monitoring | Sentry + pino logs | |

## 2. Monorepo Layout
```
stfms/
  apps/
    api/            # NestJS backend
    web/            # Next.js admin panel
    mobile/         # Flutter staff app
  packages/
    shared-types/   # OpenAPI-generated TS types, enums
  infra/
    docker-compose.yml
    seed/
  docs/             # these md files
```

## 3. Backend Module Structure (NestJS)
```
apps/api/src/
  main.ts
  common/            # guards, decorators, filters, interceptors, pipes
  config/
  prisma/
  modules/
    auth/
    users/
    branches/
    geofences/
    attendance/
    leaves/
    staff/
    documents/
    payroll/
    buses/
    routes/
    fuel/
    maintenance/
    schools/
    students/
    fees/
    payments/        # Razorpay + webhooks
    notifications/   # push, sms, whatsapp(stub)
    reports/
    jobs/            # BullMQ processors / cron
    audit/
```
Each module: `controller`, `service`, `dto`, `entity/mapper`, `*.spec.ts`.

## 4. Flutter App Structure
```
lib/
  core/            # api client (dio), env, theme, errors, storage
  features/
    auth/
    attendance/    # camera, location, geofence check
    leaves/
    salary/
    profile/
    my_bus/
  l10n/
  main.dart
```
State management: **Riverpod**. Routing: **go_router**. HTTP: **dio** with interceptors (token refresh).
Key packages: `camera`, `geolocator`, `safe_device` (or `trust_location`) for mock-location, `device_info_plus`, `flutter_secure_storage`, `firebase_messaging`.

## 5. Web App Structure
```
apps/web/src/
  app/(auth)/login
  app/(dashboard)/
    page.tsx                 # main dashboard
    schools/[id]/
    staff/
    attendance/verify/
    leaves/
    payroll/
    buses/[id]/
    students/
    settings/geofences
  components/
  lib/api.ts  (typed fetch from OpenAPI)
```

## 6. Security Standards
- Passwords: argon2/bcrypt. OTP: 6 digits, 5 min expiry, rate limited.
- Every endpoint: `JwtAuthGuard` + `RolesGuard` + `BranchScopeGuard`.
- Never trust client: geofence, time, role, and branch are re-validated server side.
- Files: private bucket; return short-lived signed URLs (5 min).
- Razorpay webhook: verify signature; idempotent processing.
- Rate limiting (Throttler), Helmet, CORS allowlist.
- Audit log table for approvals, overrides, payroll lock, manual attendance, doc access.
- PII: do not log selfies, OTPs, tokens.

## 7. Coding Standards
- TypeScript `strict: true`. ESLint + Prettier. Conventional Commits.
- DTO validation on every request. Standard error shape: `{ code, message, details }`.
- Money stored as **integer paise**. Dates stored UTC; displayed in IST (Asia/Kolkata).
- All list APIs paginated (`page`, `limit`) with filter params.
- Soft delete for staff, bus, school, student (`deleted_at`).
- Migrations only via Prisma Migrate; no manual DB edits.
- Tests: unit tests for payroll formula, geofence distance, leave balance, fee status (mandatory). E2E for attendance and payments.

## 8. Environment Variables (.env.example)
```
DATABASE_URL=
REDIS_URL=
JWT_SECRET=
JWT_REFRESH_SECRET=
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
SMS_PROVIDER_KEY=
FCM_SERVER_KEY=
APP_TIMEZONE=Asia/Kolkata
DEFAULT_GEOFENCE_RADIUS_M=100
```

## 9. Future-Ready Hooks (build interfaces now, implement later)
- `FaceVerificationService` (interface) -> AWS Rekognition / ML Kit later. Demo implementation returns `SKIPPED`.
- `MessageProvider` (interface) -> `SmsProvider`, `WhatsAppProvider` (stub).
- `StorageService` (interface) -> S3/R2/MinIO.
