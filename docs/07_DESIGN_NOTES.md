# 07_DESIGN_NOTES.md — UI design source of truth (from the owner's Figma)

Figma: https://www.figma.com/design/OOmepwRyALO09WszuQgkwx/Untitled
Frames: `M3 Home / CHECK IN` (node 3:2, 390x844), `W1 Dashboard` (node 3:6, 1440x900),
`STFMS Feature flow map` (node 4:2). Only M3 and W1 are fully designed. Every other screen
(M1, M2, M4-M12, W0, W2-W10) must be built in the SAME visual language using the tokens below.
Screen numbering now follows the flow map (it replaces the numbering in docs/03):
M1 Login, M2 OTP, M3 Home, M4 Selfie, M5 Submitted, M6 Check-in errors, M7 History, M8 Leaves,
M9 Apply leave, M10 Salary, M11 Me, M12 Notifications.
W0 Login, W1 Dashboard, W2 School detail, W3 Attendance verification, W4 Leave approvals,
W5 Staff list, W6 Staff profile, W7 Payroll, W8 Buses (Preview), W9 Students & fees (Preview),
W10 Settings (geofence, shifts, leave policy, salary config).

## Tokens (define once as CSS variables / Tailwind theme, never hardcode hex in components)
| Token | Value | Use |
|---|---|---|
| primary | #1d4ed8 | buttons, active nav text, eyebrow dates |
| primary-soft | #eaf0ff | active nav pill, icon tiles |
| bg | #f8fafc | page background |
| surface | #ffffff | cards, bars |
| border | #e2e8f0 | all 1px borders and dividers |
| text | #0f172a | headings, values |
| muted | #64748b | labels, helper text |
| success / success-bg | #166534 / #dcfce7 | Approved, Paid, Inside area, Present |
| warning / warning-bg | #92400e / #fef3c7 | Pending, Late, expiring soon |
| danger / danger-bg | #991b1b / #fee2e2 | Rejected, Overdue, Uncovered route |
| neutral-chip | #475569 on #f1f5f9 | "Preview" badge |
Radius: card 16, control/button/input 12, small tile 10, pill 999.
Card shadow: `0 1px 3px rgba(0,0,0,0.06)`. Font: Inter (see i18n fonts below).
Type: page title 26/34 semibold, section title 18/24 semibold, card title 16/22 semibold,
body 13-14, helper 12-13, eyebrow 10-11 bold uppercase +1px tracking, KPI value 25/30 semibold.

## Mobile PWA (/staff), based on M3
- Width 390 design, fluid. Content padding 20, vertical gap 30 between blocks.
- Do NOT draw the fake status bar or home indicator (the phone provides them).
- Blocks in order: eyebrow date + greeting + "Role · Branch" + bell button (48x48);
  "Today's assignment" card (bus icon tile, shift, divider, Bus number | Route);
  geofence status card (36px icon tile, "Inside check-in area", "45 m from <geofence name>", check);
  primary button 56px tall, full width, camera icon + label; helper text; "This month" card
  (Present green, Leave neutral, Late amber, divider, Estimated salary).
- Bottom nav: 4 tabs Home, Leaves, Salary, Me. 54px tall items, active = primary-soft pill + primary text.
- Button states for the main action (design only shows the first):
  OUTSIDE AREA (disabled, warning/danger tint, show distance) -> CHECK IN -> CHECK OUT -> DONE
  (success tint, show "Pending verification" / "Approved" chip).
- All data comes from the API (`/attendance/today`, `/auth/me`). The Figma texts (Ravi, MP 09 FA 2147,
  Indore branch, Morning shift 07:00-09:30) are placeholders. The real city is Pune.

## Admin web, based on W1
- Left sidebar 240px: brand block, group labels OPERATIONS (Dashboard, Schools, Staff, Attendance,
  Leaves, Payroll) and FLEET & SETTINGS (Buses, Students & Fees, Reports, Settings), workspace card at bottom.
  Nav item 40px tall, radius 10, active = primary-soft + primary text.
- Top bar 72px: global search (340px), branch switcher (Main Admin only; Branch Admin and Supervisor see
  a plain label), account menu. Add the language switcher here.
- Content padding 32. Dashboard: header (date eyebrow, title, subtitle, Add School), 5 KPI cards (112px tall),
  then 2 columns: school grid (2 columns of 79px cards, whole card clickable with chevron) and a 344px
  "Document alerts" list (icon tile, document + owner, status chip Overdue/In N days).
- Role rules: Supervisor has no Dashboard/Schools/Payroll/Settings in the sidebar; land them on Attendance.

## Preview items (keep the "Preview" pill)
Buses, Students & Fees, Reports in the sidebar, and the Pending Fees KPI. Fee amounts are not in the
database in this phase (D6 is deferred). Show the "Due" amounts on school cards and the Pending Fees KPI
from ONE static file `apps/web/src/lib/preview-data.ts`, mark them with the Preview pill and the
"Illustrative data for this preview" note, so D6 can later swap them for real queries. Do not seed students.

## i18n and type rules (design does not cover these yet, so follow them)
- Add a language switcher (EN | हिं | मरा) in the admin top bar, on M1 Login and in M11 Me.
- Inter has no Devanagari. Load Noto Sans Devanagari as the fallback in the font stack.
- The design uses `whitespace-nowrap` and 10-11px labels everywhere. That breaks with Hindi/Marathi
  (longer words, taller glyphs, clipped line-heights). In code: let labels wrap or truncate with a
  tooltip, use line-height >= 1.4 for Devanagari, and set minimum sizes: mobile body 14, mobile tab
  labels 12, admin body 13, admin small labels 12. No text below 11 except the Preview pill.
- The "Students & Fees" nav label is already shrunk to 12px in the design to fit; use 13px like the
  rest and let the Preview pill sit on the next line if needed.
- Dates in IST, numbers and money with en-IN. All status chips translated, same colours.
