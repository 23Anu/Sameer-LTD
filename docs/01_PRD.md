# PRD: Sameer Travels Fleet & Staff Management System (STFMS)

| Field | Value |
|---|---|
| Client | Sameer Travels Ltd (100+ school/route buses) |
| Version | 1.0 (Demo scope: 10 schools) |
| Status | Draft for build |

---

## 1. Problem Statement
Sameer Travels runs 100+ buses for schools and other routes. Operations are manual:
1. Staff attendance is not tracked reliably, so salary tally at month end is painful.
2. Staff take leave without notice, so bus/route coverage breaks.
3. No central place for staff documents, salary info, route/bus assignment.
4. Bus maintenance, fuel and documents (insurance, permit, fitness) are tracked ad hoc.
5. Student fee collection per school is untracked; reminders are manual.
6. Salary calculation is manual and error-prone.

## 2. Goals
- G1: Tamper-resistant attendance (live selfie + geofence + server time) with supervisor verification.
- G2: Leave applied in advance, approved digitally, visible to everyone who needs it.
- G3: One source of truth per staff: attendance, leaves, salary, documents, assigned bus/route.
- G4: Bus lifecycle visibility: docs, route, fuel, maintenance reminders.
- G5: School -> Buses -> Staff -> Students -> Fees drill-down with pending-fee reminders.
- G6: Automated monthly salary calculation from verified attendance.

## 3. Non-Goals (v1 Demo)
- Live GPS bus tracking for parents
- Biometric hardware integration
- Full accounting/GST/tally integration
- WhatsApp Business API (placeholder only; SMS/in-app notification instead)
- Face match / liveness (Phase 2 hook is kept ready)

## 4. Users & Roles
| Role | Description | Platform |
|---|---|---|
| Main Admin | Owner/HQ. Sees everything, final override | Web |
| Branch Admin | Manages one branch (its schools, buses, staff) | Web |
| Supervisor | Verifies attendance, approves leaves of their team | Web + Mobile |
| Driver | Marks attendance, applies leave, views salary/docs | Mobile |
| Conductor | same as above | Mobile |
| Attendant | same as above | Mobile |

Parents: do not log in for v1. They receive a secure payment link via SMS/in-app and pay via Razorpay.

### Permission Matrix
| Capability | Staff (Driver/Cond/Attendant) | Supervisor | Branch Admin | Main Admin |
|---|---|---|---|---|
| Mark own attendance | Yes | Yes | - | - |
| View own attendance/salary | Yes | Yes | - | - |
| Verify attendance | No | Own team/branch | Own branch | All |
| Apply leave | Yes | Yes | - | - |
| Approve leave | No | Level 1 | Level 1 | Final override |
| Manage staff | No | View | Own branch CRUD | All CRUD |
| Upload staff docs | No (view own) | No | Own branch | All |
| Manage buses/routes | No | View | Own branch | All |
| Manage schools/students/fees | No | View | Own branch | All |
| Run/lock payroll | No | No | View | Yes |
| Geofence settings | No | No | Own branch | All |

Data scoping rule: every query is filtered by `branch_id` unless role = MAIN_ADMIN.

---

## 5. Functional Requirements

### Module A: Auth & Users (Phase 1)
- A1: Login with mobile number + OTP (staff) or email + password (admin/supervisor). JWT access + refresh.
- A2: Device binding: first login registers device ID; a new device needs admin approval.
- A3: Role-based access control on all endpoints.
- **AC:** Wrong role gets 403; supervisor of Branch A cannot read Branch B data.

### Module B: Selfie Attendance (Phase 1)
- B1: Admin defines **geofences** (lat, lng, radius in m; default 100m) per school/depot. Staff are assigned to one or more geofences.
- B2: In the mobile app, "Mark Attendance" is **enabled only inside the geofence**. Else shows distance and "You are outside the allowed area".
- B3: Selfie via **live camera only** (no gallery). Capture check-in and check-out.
- B4: Server validates: (a) distance from geofence using submitted lat/lng, (b) server timestamp used (client time ignored), (c) mock-location flag false, (d) device ID matches bound device, (e) not already checked in.
- B5: Record is `PENDING_VERIFICATION`. Stored with selfie URL, lat/lng, accuracy, server time, device ID.
- B6: Supervisor sees a daily list of branch attendance with selfie thumbnails; can Approve / Reject (with reason) individually or bulk.
- B7: Only `APPROVED` records count in salary.
- B8: Missed punches: supervisor can add a manual attendance with mandatory reason; flagged `MANUAL` and audit-logged.
- B9: Shift rule (demo): check-in after 30 min of shift start = `LATE`; worked < 4h = `HALF_DAY`.
- **AC:** Check-in at 500m from geofence is rejected by server even if the app is tampered. Mock GPS is blocked.

### Module C: Leave Management (Phase 1)
- C1: Staff applies: type (Casual / Sick / Unpaid), from-to dates, reason, optional attachment.
- C2: Must apply at least 1 day in advance (emergency/same-day only marked by supervisor on behalf).
- C3: Balance rule (demo): 12 paid leaves/year (1/month accrual). Exceeding becomes Unpaid.
- C4: Flow: Staff -> Supervisor/Branch Admin (L1) approves/rejects -> Main Admin can view and override.
- C5: Leave calendar: supervisor sees who is on leave on any date, and which bus/route is **uncovered**.
- C6: Approved leave auto-creates attendance entries of type `LEAVE_PAID` / `LEAVE_UNPAID`.
- C7: Notifications to staff on approve/reject.
- **AC:** Applying for today is blocked. Overlapping leave requests are blocked.

### Module D: Staff Profile, Documents & Assignment (Phase 2)
- D1: Staff profile: personal info, role, branch, joining date, salary config, license no. (drivers), emergency contact.
- D2: Admin uploads documents (Aadhaar, license, police verification, salary slips, offer letter). Staff can view/download own docs.
- D3: Document expiry (e.g., driving license) with alerts 30/15/7 days before.
- D4: Assignment: staff -> bus -> route (with effective dates). Staff app shows "My Bus & Route" today.
- D5: Staff dashboard: days worked this month, leaves left, estimated salary.

### Module E: Payroll (Phase 2)
Demo formula:
```
per_day      = monthly_salary / 30
paid_days    = present + (0.5 x half_days) + approved_paid_leave + weekly_offs(configurable)
gross        = paid_days x per_day
overtime     = overtime_hours x overtime_rate   (optional)
net          = gross + overtime - advances - deductions
```
- E1: Admin runs payroll for a month (draft) -> reviews -> locks. Locked payroll cannot be edited.
- E2: Advances and deductions added manually with reason.
- E3: Salary slip PDF per staff; staff can view/download.
- E4: Payroll summary export (CSV/Excel) for tally.
- **AC:** Only approved attendance counts. Payroll shows a per-day breakdown for transparency.

### Module F: Bus & Maintenance (Phase 3)
- F1: Bus master: reg no., model, capacity, branch, status (Active/Maintenance/Retired).
- F2: Bus documents with expiry: Insurance, Permit, Fitness, PUC, Road Tax. Soft copy upload + expiry alerts.
- F3: Route master: name, school, stops, pickup/drop timings; bus <-> route assignment.
- F4: Fuel log: date, litres, amount, odometer, filled by. Mileage (km/l) auto-calculated.
- F5: Maintenance: service log + **next service due** by date or odometer; reminders.
- F6: Bus detail page: docs, current route, assigned driver/conductor/attendant, fuel & service history.

### Module G: Schools, Students & Fees (Phase 4)
- G1: School master with contact, branch, routes.
- G2: School detail page: routes -> buses -> staff -> fee summary (collected / pending).
- G3: Student master: name, class, parent name/phone, school, route, fee plan (monthly or EMI instalments).
- G4: Student list with filters: **Paid / Pending / Partial**, class, route.
- G5: Online payment via **Razorpay** (UPI/card). Payment link per instalment. Webhook marks as paid.
- G6: Reminders for pending fees: scheduled job sends SMS/in-app (WhatsApp provider is a pluggable interface; stub in demo).
- G7: Receipt PDF per payment.

### Module H: Dashboard & Reports
- Main Admin: 10 schools list with cards (buses, staff, pending fees, today's attendance %).
- Reports: attendance, leave, payroll, fee collection, document expiry, fuel/mileage. Export CSV.

---

## 6. Non-Functional Requirements
| Area | Requirement |
|---|---|
| Security | HTTPS, JWT, RBAC, bcrypt, signed URLs for selfies/docs, audit log for approvals/payroll |
| Privacy | Selfies/docs not publicly accessible; retention policy configurable |
| Performance | API p95 < 500ms; attendance submit < 3s on 4G |
| Reliability | Retry on poor network; idempotency key on attendance and payments |
| Scalability | Designed for 100+ buses, ~500 staff, ~20k students without redesign |
| Compatibility | Android 8+ (primary), iOS later; admin on modern browsers |
| Auditability | Who verified/approved/overrode what and when |
| Localization | English now; structure ready for Hindi/Marathi strings |

## 7. Demo Scope (10 schools)
1. Seed: 1 Main Admin, 2 branches, 10 schools, ~20 buses, ~40 staff, ~300 students.
2. Main Admin dashboard -> school drill-down.
3. Staff selfie attendance in geofence + supervisor verification.
4. Leave apply -> approve -> calendar shows coverage gap.
5. One sample month payroll with salary slip.
6. Razorpay **test mode** payment for a student.
7. Pending-fee reminder triggered (stub/SMS log).

## 8. Phased Roadmap
| Phase | Modules |
|---|---|
| 1 | A, B, C (+ basic dashboard) |
| 2 | D, E |
| 3 | F |
| 4 | G, H, reminders |
| 5 (future) | Face match, liveness, live bus tracking, parent app, WhatsApp API, Tally export |

## 9. Success Metrics
- >95% attendance records verified within 24h
- Payroll prep time reduced from days to under 1 hour
- 0 uncovered routes due to un-notified leave
- Fee follow-up manual calls reduced by 70%

## 10. Risks & Mitigations
| Risk | Mitigation |
|---|---|
| Fake GPS / old selfie | Server geofence check, mock-location block, live camera only, device binding, supervisor review |
| Poor network on buses/depots | Local queue + retry, server timestamp on sync with tolerance rule |
| Low digital literacy of staff | Minimal UI, big buttons, Hindi labels (Phase 2) |
| Fee gateway KYC delay | Test mode for demo; client KYC started early |
| Scope creep | Phase-wise sign-off and change-request process |

## 11. Assumptions
- Every staff member has an Android smartphone with a camera and GPS.
- Branch = administrative unit; schools and buses belong to a branch.
- Leave/salary rules are demo defaults and configurable later from admin settings.

## 12. Open Questions for Client
1. Real salary rules: weekly off, PF/ESI, overtime, night allowance?
2. Real leave policy per role?
3. Fee structure: monthly vs term-wise vs EMI; late fee?
4. Do parents need an app/login later?
5. WhatsApp Business API budget and timeline?
6. Data retention period for selfies?
