# System Design

## 1. Architecture
```
 Flutter App (Staff)        Next.js Admin Web
        \                      /
         \--- HTTPS REST ----/
                  |
            NestJS API  ----------- Swagger/OpenAPI
        (Auth, RBAC, Modules)
          |       |        |
     PostgreSQL  Redis   S3 (private)
                  |
              BullMQ Workers (cron + jobs)
                  |
    FCM / SMS / WhatsApp(stub) / Razorpay (webhooks back to API)
```

## 2. Core Rules (apply everywhere)
1. Server is the source of truth for time, location validation, role and branch scoping.
2. Money = integer paise. Timestamps = UTC. Display = IST.
3. All state changes on attendance, leave, payroll, fees write an `audit_logs` row.
4. Idempotency key on `POST /attendance/*` and payment webhooks.

## 3. Database Schema (PostgreSQL)

### Identity & Org
```
branches(id, name, city, address, created_at)
users(id, branch_id FK, role ENUM[MAIN_ADMIN,BRANCH_ADMIN,SUPERVISOR,DRIVER,CONDUCTOR,ATTENDANT],
      name, phone UNIQUE, email, password_hash NULL, is_active, joined_on,
      supervisor_id FK users NULL, deleted_at, created_at)
devices(id, user_id FK, device_id, model, status ENUM[ACTIVE,PENDING,BLOCKED], registered_at)
refresh_tokens(id, user_id, token_hash, expires_at, revoked_at)
audit_logs(id, actor_id, action, entity, entity_id, before JSONB, after JSONB, ip, created_at)
```

### Geofence & Attendance
```
geofences(id, branch_id, name, lat, lng, radius_m DEFAULT 100, school_id NULL, is_active)
staff_geofences(user_id, geofence_id)           -- allowed punch locations
shifts(id, branch_id, name, start_time, end_time, grace_min DEFAULT 30)
user_shifts(user_id, shift_id, effective_from, effective_to)

attendance(id, user_id, date, geofence_id,
  check_in_at, check_in_lat, check_in_lng, check_in_accuracy_m, check_in_selfie_key, check_in_distance_m,
  check_out_at, check_out_lat, check_out_lng, check_out_selfie_key, check_out_distance_m,
  device_id, source ENUM[APP,MANUAL],
  day_status ENUM[PRESENT,HALF_DAY,LATE,ABSENT,LEAVE_PAID,LEAVE_UNPAID,WEEKLY_OFF],
  verification ENUM[PENDING,APPROVED,REJECTED],
  verified_by FK users NULL, verified_at, reject_reason, manual_reason,
  face_check ENUM[SKIPPED,PASSED,FAILED] DEFAULT SKIPPED,
  flags TEXT[],               -- LATE, LOW_ACCURACY, etc.
  UNIQUE(user_id, date))
```

### Leave
```
leave_policies(id, branch_id, paid_per_year DEFAULT 12, min_advance_days DEFAULT 1)
leave_balances(user_id, year, paid_total, paid_used)
leaves(id, user_id, type ENUM[CASUAL,SICK,UNPAID], from_date, to_date, days NUMERIC,
       reason, attachment_key, status ENUM[PENDING,APPROVED,REJECTED,CANCELLED],
       l1_by, l1_at, l1_remark, override_by, override_at, created_at)
```

### Staff Docs & Assignment
```
staff_profiles(user_id PK, dob, address, license_no, license_expiry, emergency_contact,
               monthly_salary_paise, overtime_rate_paise, weekly_off_day)
documents(id, owner_type ENUM[STAFF,BUS], owner_id, doc_type, file_key, expiry_date, uploaded_by, created_at)
assignments(id, user_id, bus_id, route_id, effective_from, effective_to)
```

### Payroll
```
payroll_runs(id, branch_id, month, year, status ENUM[DRAFT,LOCKED], run_by, locked_by, locked_at,
             UNIQUE(branch_id, month, year))
payroll_items(id, run_id, user_id, paid_days NUMERIC, present, half_days, paid_leave, unpaid_leave, absent,
              gross_paise, overtime_paise, advance_paise, deduction_paise, net_paise, breakdown JSONB, slip_key)
salary_adjustments(id, user_id, month, year, kind ENUM[ADVANCE,DEDUCTION,BONUS], amount_paise, reason, added_by)
```

### Buses, Routes, Maintenance
```
buses(id, branch_id, reg_no UNIQUE, model, capacity, status ENUM[ACTIVE,MAINTENANCE,RETIRED], odometer_km, deleted_at)
routes(id, branch_id, school_id, name, pickup_time, drop_time, bus_id NULL)
route_stops(id, route_id, seq, name, lat, lng)
fuel_logs(id, bus_id, date, litres, amount_paise, odometer_km, filled_by, receipt_key)
maintenance_logs(id, bus_id, date, type, cost_paise, odometer_km, notes, next_due_date, next_due_km)
```

### Schools, Students, Fees, Payments
```
schools(id, branch_id, name, contact_person, phone, address, deleted_at)
students(id, school_id, route_id, name, class, section, parent_name, parent_phone, is_active, deleted_at)
fee_plans(id, school_id, name, total_paise, installments INT, frequency ENUM[MONTHLY,TERM,ONE_TIME])
student_fee_installments(id, student_id, fee_plan_id, seq, due_date, amount_paise,
                         paid_paise DEFAULT 0, status ENUM[PENDING,PARTIAL,PAID,OVERDUE])
payments(id, installment_id, student_id, razorpay_order_id, razorpay_payment_id, amount_paise,
         status ENUM[CREATED,CAPTURED,FAILED,REFUNDED], paid_at, receipt_key, raw JSONB)
reminders(id, student_id, installment_id, channel ENUM[SMS,INAPP,WHATSAPP], status, sent_at, provider_ref)
notifications(id, user_id, title, body, type, read_at, created_at)
```
Indexes: `attendance(user_id,date)`, `attendance(verification,date)`, `leaves(user_id,status)`, `student_fee_installments(status,due_date)`, `documents(expiry_date)`.

## 4. API Surface (REST, prefix `/api/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/otp/request`, `/auth/otp/verify`, `/auth/login`, `/auth/refresh`, `/auth/logout` |
| Users | `GET/POST /users`, `GET/PATCH/DELETE /users/:id`, `POST /users/:id/device/approve` |
| Geofence | `GET/POST /geofences`, `PATCH/DELETE /geofences/:id`, `POST /users/:id/geofences` |
| Attendance | `GET /attendance/today`, `POST /attendance/check-in` (multipart: selfie, lat, lng, accuracy, mock_flag, device_id, idem_key), `POST /attendance/check-out`, `GET /attendance/me?month=`, `GET /attendance?date=&status=&branch=`, `POST /attendance/:id/verify` (approve/reject), `POST /attendance/bulk-verify`, `POST /attendance/manual` |
| Leaves | `POST /leaves`, `GET /leaves/me`, `GET /leaves?status=`, `POST /leaves/:id/approve`, `/reject`, `/override`, `POST /leaves/:id/cancel`, `GET /leaves/calendar?from=&to=`, `GET /leaves/balance/me` |
| Staff | `GET /staff/:id/summary`, `POST /staff/:id/documents`, `GET /documents/:id/url` |
| Payroll | `POST /payroll/run`, `GET /payroll/runs/:id`, `POST /payroll/runs/:id/lock`, `POST /payroll/adjustments`, `GET /payroll/me`, `GET /payroll/items/:id/slip`, `GET /payroll/runs/:id/export` |
| Buses | `CRUD /buses`, `/routes`, `POST /buses/:id/documents`, `CRUD /buses/:id/fuel`, `CRUD /buses/:id/maintenance`, `GET /buses/:id/overview` |
| Schools | `CRUD /schools`, `GET /schools/:id/overview` (routes, buses, staff, fee summary) |
| Students | `CRUD /students`, `POST /students/import` (CSV), `GET /students?school=&status=&class=` |
| Fees | `POST /fee-plans`, `POST /students/:id/fees/generate`, `GET /students/:id/installments`, `POST /installments/:id/pay-link` |
| Payments | `POST /payments/razorpay/order`, `POST /payments/razorpay/webhook` (signature verified), `GET /payments/:id/receipt` |
| Reminders | `POST /reminders/send` (filter based), `GET /reminders` |
| Reports | `GET /reports/{attendance,leave,payroll,fees,expiry,fuel}?...&format=csv` |
| Dashboard | `GET /dashboard/summary` |

## 5. Key Flows

### 5.1 Check-in (most critical)
```
App: get GPS -> compute local distance (UX only) -> enable button if inside radius
App: open live camera -> capture -> POST /attendance/check-in
API: authenticate -> RolesGuard
  1. Idempotency check
  2. Device ID == bound device? else 403 DEVICE_MISMATCH
  3. mock_flag true OR accuracy > 50m? else reject MOCK_LOCATION / LOW_ACCURACY
  4. Haversine(lat,lng, geofence) <= radius_m ? else 422 OUTSIDE_GEOFENCE
  5. Existing check-in today? else 409
  6. now = server time (UTC); compute LATE vs shift
  7. Upload selfie to S3 (private), store key
  8. FaceVerificationService.verify() -> SKIPPED (demo)
  9. Insert attendance(verification=PENDING), audit log
  10. Notify supervisor (optional digest)
Return 201 with status.
```
Check-out: same validations; requires an existing check-in; computes worked hours and sets `HALF_DAY` if < 4h.

### 5.2 Verification
Supervisor opens pending list (scoped to own branch/team) -> approves or rejects with reason -> row updated, audit log, staff notified on reject. Nightly job: attendance PENDING older than 48h -> notify branch admin escalation.

### 5.3 Leave
```
Staff POST /leaves -> validate: from_date >= tomorrow, no overlap, compute days (skip weekly offs)
 -> status PENDING; notify supervisor
Supervisor approve -> status APPROVED; decrement balance (paid first, rest UNPAID);
 -> create attendance rows (LEAVE_PAID/LEAVE_UNPAID, verification APPROVED, source MANUAL) for each date
Main Admin override can flip decision; balance and attendance rows recomputed in one transaction.
Calendar API joins assignments to flag routes with no available driver/conductor.
```

### 5.4 Payroll
```
POST /payroll/run {branch, month, year}
 For each active staff:
   rows = attendance where verification = APPROVED within month
   present, half_days, paid_leave, unpaid, absent computed (days without approved row and not weekly off = ABSENT)
   per_day = monthly_salary / 30
   paid_days = present + 0.5*half + paid_leave + weekly_offs
   gross = round(paid_days * per_day)
   overtime = OT hours (approved) * rate
   net = gross + overtime - advances - deductions
   store breakdown JSON per day
 Run status DRAFT (re-runnable) -> LOCK (immutable, generates PDF slips async)
```
Warn in UI if any attendance is still PENDING in that month before allowing lock.

### 5.5 Fees & Razorpay
```
Admin creates fee plan -> generate installments per student
Pay link: POST /installments/:id/pay-link -> create Razorpay order/payment link (amount, student ref)
Parent pays -> Razorpay webhook -> verify signature -> idempotent upsert payment CAPTURED
 -> installment.paid_paise += amount; status PAID/PARTIAL -> generate receipt PDF
Nightly cron: installments past due_date and not PAID -> OVERDUE
```

### 5.6 Reminder Automation
Cron daily 10:00 IST: select installments `PENDING/OVERDUE` where due within 3 days or overdue; skip if reminded in last 3 days; enqueue message via `MessageProvider` (SMS now, WhatsApp later) with pay link; log in `reminders`. Admin can also trigger manually from the filtered student list.

### 5.7 Expiry Alerts
Daily cron: documents (staff + bus) with `expiry_date` in 30/15/7 days -> notifications to branch admin and owner. Bus `maintenance_logs.next_due_*` and odometer thresholds likewise.

## 6. Background Jobs (BullMQ)
| Job | Schedule |
|---|---|
| fee-reminder | daily 10:00 IST |
| mark-overdue | daily 00:30 |
| doc-expiry-alerts | daily 09:00 |
| maintenance-alerts | daily 09:15 |
| pending-verification-escalation | daily 18:00 |
| generate-slip-pdf | on payroll lock |
| absent-autofill | nightly (rows for no-show staff, status ABSENT pending) |

## 7. Error Codes
`OUTSIDE_GEOFENCE, MOCK_LOCATION, LOW_ACCURACY, DEVICE_MISMATCH, ALREADY_CHECKED_IN, LEAVE_TOO_LATE, LEAVE_OVERLAP, PAYROLL_LOCKED, FORBIDDEN_BRANCH, PAYMENT_SIGNATURE_INVALID`

## 8. Seed Data (demo)
1 main admin, 2 branches (each 1 branch admin + 2 supervisors), 10 schools, 20 buses, 40 staff (mixed roles), geofences for all schools, 300 students with fee plans (mix of paid/pending), 1 month attendance history, a few pending leaves, 1 locked payroll month.

## 9. Observability & Deployment
Sentry for API/web/mobile; structured logs; health endpoint `/health`; Docker images; staging + prod envs; daily DB backup; S3 versioning.
