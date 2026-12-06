# Wireframes (Low-Fidelity, ASCII)

Design principles: large tap targets in mobile app, minimal text, status colors (Green = approved/paid, Amber = pending, Red = rejected/overdue). Admin web uses sidebar + table-first layout.

---
## PART 1: STAFF MOBILE APP

### M1. Login
```
+------------------------------+
|        SAMEER TRAVELS        |
|                              |
|  Mobile Number               |
|  [ +91 __________ ]          |
|                              |
|  [      Send OTP       ]     |
|                              |
|  OTP [ _ _ _ _ _ _ ]         |
|  [       Login         ]     |
+------------------------------+
```

### M2. Home
```
+------------------------------+
| Hi, Ramesh (Driver)      [bell]
| Branch: Pune East            |
|------------------------------|
| TODAY  Mon, 8 Dec            |
| Bus: MH12 AB 1234            |
| Route: Anuj School - R2      |
| Shift: 06:30 - 14:30         |
|                              |
| +--------------------------+ |
| |  [ CHECK IN ]            | |
| |  You are 45 m from       | |
| |  Anuj School (inside)    | |
| +--------------------------+ |
|                              |
| This Month                   |
| Present 18 | Leave 1 | Late 2|
| Est. Salary: Rs 14,200       |
|------------------------------|
| [Home][Leaves][Salary][Me]   |
+------------------------------+
```
Button states: `OUTSIDE AREA` (disabled, shows distance) -> `CHECK IN` -> `CHECK OUT` -> `DONE`.

### M3. Selfie Capture
```
+------------------------------+
| <  Mark Check-In             |
|  +------------------------+  |
|  |                        |  |
|  |     (front camera)     |  |
|  |        [ face ]        |  |
|  +------------------------+  |
|  Location OK  | Time: server |
|  [      CAPTURE       ]      |
|  After capture: [Retake][Submit]
+------------------------------+
```
Result screen: "Submitted. Waiting for supervisor verification" with status chip.

### M4. Attendance History
```
Month: [ Dec 2026 v ]
Date   In     Out    Status
06 Dec 06:28  14:35  Approved (green)
05 Dec 06:40  14:30  Pending  (amber)
04 Dec --     --     Rejected: reason (red)
03 Dec Leave (Casual)
```

### M5. Leaves
```
Balance: Paid 9 / 12   Used 3
[ + Apply Leave ]
Upcoming / History
10 Dec - 11 Dec  Casual   Pending
20 Nov           Sick     Approved
```
Apply form: Type, From, To, Reason, Attachment, [Submit]. Same-day dates disabled.

### M6. Salary
```
Dec 2026 (so far)
Days worked 18 | Per day Rs 767
Gross Rs 13,806  Advance -Rs 1,000
Estimated Net Rs 12,806
Past slips: Nov 2026 [PDF]  Oct 2026 [PDF]
```

### M7. Profile & Documents
Name, role, branch, assigned bus/route. Documents list (License, Aadhaar, Offer letter) with view/download.

---
## PART 2: ADMIN WEB PANEL

### W0. Layout
```
+---------+--------------------------------------------+
| LOGO    | Search...                     Branch v  User |
| Dashboard|                                           |
| Schools |            (page content)                  |
| Staff   |                                            |
| Attendance                                           |
| Leaves  |                                            |
| Payroll |                                            |
| Buses   |                                            |
| Students|                                            |
| Reports |                                            |
| Settings|                                            |
+---------+--------------------------------------------+
```

### W1. Main Dashboard
```
KPI: [Staff Present 34/40] [Pending Verifications 6] [Leaves Today 3]
     [Pending Fees Rs 2.4L] [Docs Expiring 5]

Schools                                 [ + Add School ]
+----------+----------+----------+
| Anuj Sch | Vidya    | Delhi PS |
| Buses 4  | Buses 3  | Buses 2  |
| Staff 9  | Staff 7  | Staff 5  |
| Due 40k  | Due 25k  | Due 12k  |
+----------+----------+----------+
Alerts: License expiring (Ramesh) | Bus MH12.. insurance 7 days
```

### W2. School Detail
```
< Schools / Anuj School
Tabs: [Overview] [Routes] [Buses] [Staff] [Students] [Fees]

Routes:   R1 (Kothrud) | R2 (Baner) | + Add
Buses:    MH12 AB 1234 (R2) Active
Staff:    Ramesh (Driver), Sunil (Conductor) ...
Fee Summary: Collected Rs 3.2L | Pending Rs 40k | Students 220
```

### W3. Students (with Fee filters)
```
Filters: Class [v] Route [v] Status [All|Paid|Pending|Partial]
[ Send Reminder to Pending (42) ]   [Export]
Name      Class  Route  Parent Phone  Due     Status
Aarav S.  5-A    R2     98xxxxxx12    Rs 2000 Pending
Meera K.  6-B    R1     98xxxxxx45    -       Paid
```
Row click: student drawer with instalments, payment history, [Send payment link].

### W4. Attendance Verification (Supervisor)
```
Date [ 6 Dec ]  Branch [v]  Status [Pending]   [Approve All Selected]
[ ] Selfie  Name    Role    In      Out    Dist   Flags      Action
[ ] (img)   Ramesh  Driver  06:28   14:35  40m    -          [OK][Reject]
[ ] (img)   Sunil   Cond.   06:55   --     90m    Late       [OK][Reject]
Click selfie -> large preview + map pin + device + server time.
[ + Add manual attendance ] (reason required)
```

### W5. Leave Approvals
```
Tabs: [Pending] [Approved] [Rejected] | [Calendar view]
Name   Type    Dates       Days  Balance  Bus/Route impact     Action
Ramesh Casual  10-11 Dec   2     9        R2 uncovered!        [Approve][Reject]
Calendar: colored chips per staff per day; red marker where route has no driver.
```

### W6. Staff List & Profile
List: Name, Role, Branch, Bus, Status, [View]. Profile tabs: [Details] [Attendance] [Leaves] [Salary] [Documents] [Assignment].
Documents tab: upload button, type, expiry date, view/download.

### W7. Payroll
```
Month [ Nov 2026 ]  Status: DRAFT   [Run Payroll] [Lock] [Export CSV]
Staff   Paid Days  Gross    OT    Advance  Deduct  Net
Ramesh  26         19,942   0     1,000    0       18,942  [Details][Slip]
Details drawer shows per-day breakdown. Add Advance/Deduction inline.
```

### W8. Buses
List: Reg no, Branch, Route, Driver, Status, Next service, Doc status.
Bus detail tabs: [Overview] [Documents] [Fuel] [Maintenance] [Route & Staff].
Fuel tab: add entry (date, litres, amount, odometer) + mileage chart.
Maintenance: next due date/odometer with reminder chip.

### W9. Settings
Geofences (map with draggable pin + radius slider), shifts, leave policy, salary config, notification templates.
