# Agent Guide (Read this FIRST)

You are acting as a senior full-stack engineer + tech lead building **Sameer Travels Fleet & Staff Management System**.

## Source of truth (read in order)
1. `01_PRD.md`: what to build and acceptance criteria
2. `02_TECH_STACK.md`: fixed stack, structure, standards (do not substitute tech)
3. `03_WIREFRAMES.md`: screens
4. `04_SYSTEM_DESIGN.md`: schema, APIs, flows

If something conflicts, PRD wins on behavior, SYSTEM_DESIGN wins on implementation. If something is missing, make the simplest reasonable decision, document it in `docs/DECISIONS.md`, and continue. Do not stop to ask unless blocked.

## Working Rules
- Build in the milestone order below. Finish, test, and commit each milestone before moving on.
- Before each milestone: write a short plan. After: summarize what was done, what is stubbed, how to run.
- Never trust client input for geofence, time, role, or branch. Re-validate on server.
- Write unit tests for: haversine/geofence, leave days & balance, payroll formula, fee status transitions.
- No secrets in code. Provide `.env.example`.
- Keep modules decoupled. Use interfaces for `StorageService`, `FaceVerificationService`, `MessageProvider`.
- Keep UI clean and simple. Mobile: big buttons, minimal text.
- Use seed script so the demo is usable right after `docker compose up` + `npm run seed`.

## Milestones

### M0: Foundation
Monorepo, Docker Compose (Postgres, Redis, MinIO), NestJS skeleton, Prisma schema from SYSTEM_DESIGN, migrations, Swagger, global guards, error format, audit service, seed script (users + branches + schools).
**Done when:** `GET /health` ok, Swagger loads, seed runs.

### M1: Auth & Users
OTP (log OTP to console in dev), email/password login, JWT + refresh, roles guard, branch scope guard, device binding, user CRUD.
**Done when:** supervisor of Branch A gets 403 for Branch B data (test).

### M2: Geofence + Attendance (API)
Geofence CRUD, staff-geofence mapping, check-in/out with all validations from flow 5.1, selfie upload, verification endpoints, manual attendance, bulk verify.
**Done when:** tests prove outside-radius, mock-location, duplicate, device-mismatch are rejected.

### M3: Admin Web (Shell + Attendance + Staff)
Next.js app, login, layout, dashboard stub, staff CRUD, geofence settings (map), attendance verification screen (selfie preview, bulk approve).

### M4: Flutter Staff App v1
Login(OTP), home with live geofence state, camera capture (front, live only), submit, history, mock-location detection, device ID. Offline: queue failed submit and retry (server still decides).
**Done when:** end-to-end: staff check-in on emulator with mocked-inside location -> appears in web verify list.

### M5: Leave Management
API + web approval + calendar with route-uncovered warning + mobile apply/history/balance.

### M6: Staff Docs, Assignment, Payroll
Documents upload/view with expiry, assignments, payroll run/lock/export, adjustments, salary slip PDF, mobile salary screen.

### M7: Buses, Routes, Fuel, Maintenance
Per PRD module F, plus expiry/maintenance alerts job and bus detail page.

### M8: Schools, Students, Fees, Razorpay
School detail drill-down, student CSV import, fee plans, installments, filters (Paid/Pending/Partial), Razorpay test-mode pay link + webhook + receipt, reminder job with SMS/stub provider, manual "Send reminder to pending".

### M9: Dashboard, Reports, Hardening
Main dashboard KPIs, reports + CSV, rate limiting, security review checklist, E2E tests, README with demo script, Postman/Swagger export.

## Definition of Done (every milestone)
- [ ] Lint + typecheck pass
- [ ] Unit/E2E tests for the milestone pass
- [ ] RBAC verified for each new endpoint
- [ ] Audit logs written for sensitive actions
- [ ] Docs/README updated, seed updated
- [ ] No TODOs left without a DECISIONS.md note

## Demo Script (final acceptance)
1. Main admin logs in -> sees 10 schools with stats.
2. Opens Anuj School -> routes, buses, staff, fee summary.
3. Staff (mobile) checks in inside geofence -> supervisor approves on web.
4. Staff tries from outside/mock location -> blocked.
5. Staff applies leave for tomorrow -> supervisor approves -> calendar shows route gap.
6. Admin runs payroll for sample month -> locks -> downloads slip.
7. Student pending fee -> pay link -> Razorpay test payment -> status becomes Paid.
8. Filter Pending students -> Send reminder -> reminder log shows entries.

## Do NOT
- Do not add features outside PRD for v1 (no live bus tracking, no face match, no WhatsApp API).
- Do not store files publicly or return permanent file URLs.
- Do not compute money using floats.
- Do not skip tests for formulas.
