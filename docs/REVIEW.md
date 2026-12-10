# REVIEW.md — D0 review (reviewer: Claude)

Verdict: D0 PASS. Fix the items below, then start D1 only after the user confirms.

## Must fix before D1
1. Timestamps: migration uses TIMESTAMP(3) (no tz) but DECISIONS.md #1 says
   TIMESTAMPTZ. Add `@db.Timestamptz(3)` to all DateTime fields (check_in_at,
   check_out_at, verified_at, created_at, etc.), regenerate the init migration
   (DB is demo-only, reset is fine). Otherwise correct DECISIONS.md.
2. env.validation.ts: JWT_SECRET, JWT_REFRESH_SECRET, SIGNED_URL_SECRET and
   DATABASE_URL have insecure defaults. Make them required when
   NODE_ENV=production (fail on boot). Also verify the DEMO_MODE parse:
   `z.string().transform().default('true')`. Add a unit test that
   DEMO_MODE='false' => false, undefined => true, and that demo login is
   impossible when false.
3. BranchScopeGuard: `if (!user) return true` is fail-open. Make it throw
   401/403. It only checks branchId in query/body/params. Routes like
   `/attendance/:id/verify` take an entity id, so services MUST load the row
   and compare its branch with the actor's branch (MAIN_ADMIN excepted).
   Do this in D1 verification/leave/payroll services and add 403 tests.

## D1 requirements to keep in mind
- Check-in: validate in the order from docs/04 section 5.1. Haversine on the
  server, accuracy <= 50m, mock flag. Duplicate check relies on
  UNIQUE(user_id,date) + idem key; handle Prisma P2002 and return
  ALREADY_CHECKED_IN (409), not a 500.
- Selfie: reject non-image mime and size > 5 MB. Never accept client time.
- Signed URL: HMAC over (key, expiry) with SIGNED_URL_SECRET, verify with
  timingSafeEqual, reject path traversal in keys.
- Refresh tokens: store hash only, rotate on use, revoke on logout.
- Staff OTP 123456 only when DEMO_MODE=true; rate limit login endpoints
  (stricter than the global 120/min).
- Audit log on verify, reject, bulk-verify, manual attendance. Bulk verify
  must be one transaction.
- Late/half-day rules need tests at boundaries (exactly 30 min, exactly 4h).
- Tests: outside radius, mock location, low accuracy, duplicate, wrong role,
  supervisor Branch A vs Branch B entity id (403).

## Nice to have (non-blocking)
- Seed uses a known password (Sameer@123) and the repo is public. Before D8
  deploy, read the demo password from env, and do not expose the deployed API
  with the default password on a real client URL.
- Health endpoint is public and returns demoMode; drop demoMode in the
  deployed build.
- Add a demo credentials table to the README at D8.

## Answers to open questions
1. Rule C in full: "UI rules: clean aur simple. Mobile pe min 56px buttons,
   ek screen pe ek kaam, icon + text dono. Admin pe sidebar + table-first,
   kam rang, bada font. Empty states aur errors bhi teeno language mein."
2. The 300 students rows in Neon: delete them (and any related rows) so no
   KPI or count can leak them while D6 is hidden. Seed stays students-free.
3. Production secrets: needed only at D8. Do not ask until then.

## Next
Fix items 1-3, push, update HANDOFF.md, then STOP for confirmation before D1.

---

# Review round 2 (commit 3c5f277): D0 fixes APPROVED

Checked: all 22 timestamp columns are `Timestamptz(3)`, the rest are `@db.Date`, none missed.
env validation fails on boot in production and has DEMO_MODE tests. BranchScopeGuard is
fail-closed, and `assertBranchAccess()` exists for entity routes. Students = 0 on Neon.

## D1: GO
Build D1 exactly as listed under "Next Milestone" in HANDOFF.md plus the "D1 requirements"
section above. Extra points for this round:
- Every service method that loads an entity by id must call `assertBranchAccess()` before
  acting. Add a test per module (verify, bulk-verify, manual attendance).
- Bulk-verify must check branch access for EVERY id before updating any row, otherwise a
  Branch A supervisor could approve Branch B rows by mixing ids. Test this explicitly.
- Staff app sends `device_id`; log it, do not block in demo mode.
- Login endpoints: throttle (e.g. 5/min per IP), and return the same error for wrong user
  vs wrong password.
- Keep the final response shape consistent: `{ code, message, details }` for errors.
- Run lint, typecheck and tests, include real output in HANDOFF.md, then STOP.
  Do not start D2 until the reviewer says "D2 go".

---

# Review round 3 (commit 75b48a6): D1 — NOT approved yet, 1 blocker + 4 must-fix

Good: signed-URL HMAC + timingSafeEqual + traversal guard, refresh tokens hashed and rotated,
bulk-verify checks every id before updating, assertBranchAccess used on all entity routes,
P2002 handled, idempotency replay, same login error for all failures, DEMO_MODE gate.
Note: reviewer could not run the full jest suite (Prisma engines blocked in review sandbox),
so test results below are from HANDOFF.md only. Please paste real `npm test` output again.

## BLOCKER 1: mock_flag is always true (every real check-in is rejected as MOCK_LOCATION)
`PunchAttendanceDto.mock_flag` uses `@Transform(({ value }) => value === true || value === 'true')`.
main.ts has `enableImplicitConversion: true`, which converts the multipart string 'false'
to boolean true BEFORE the Transform runs. Verified with a probe: 'false' => true.
Fix: `@Transform(({ obj }) => obj.mock_flag === true || obj.mock_flag === 'true')`
(probe with this: 'false' => false, 'true' => true). Add a unit test that runs the real
ValidationPipe from main.ts (same options) on a multipart-style body with mock_flag 'false'
and 'true'. Also add an e2e-style test that a normal inside-geofence check-in succeeds.
Do the same check for any other boolean in multipart/query DTOs.

## MUST FIX
2. Self-approval: SUPERVISOR can check in AND verify / manual-mark their own attendance.
   Block `actor.id === target user id` in verify, bulkVerify (any row) and createManual
   for every role below MAIN_ADMIN. Tests for each.
3. Check-out after approval: checkOut updates a row that may already be APPROVED/REJECTED
   and can silently change dayStatus (e.g. to HALF_DAY) on an approved record.
   On check-out: if verification != PENDING, set verification back to PENDING and clear
   verifiedBy/verifiedAt/rejectReason, and write an audit log of that reset. Also block
   check-out on a REJECTED row (supervisor must use manual attendance).
4. createManual: reject future dates (IST today is the max), and add a `// TODO(D5)`
   note in DECISIONS.md that manual edits must be blocked once payroll for that month is
   LOCKED. Reason min length 3 is too weak; use 10.
5. Trust proxy: throttling uses req.ip. On Render/Vercel everything arrives from the proxy IP,
   so 5 logins/min would be shared by ALL users in the deployed demo. Add
   `app.set('trust proxy', 1)` via the express adapter (env TRUST_PROXY=1) now, and mention
   it in the D8 deploy notes.

## SHOULD FIX (small)
- Selfie: mimetype is client-declared. Add a magic-byte check (JPEG FF D8 FF, PNG 89 50 4E 47,
  WEBP RIFF....WEBP) before saving. Also, if DB insert fails after upload, delete the object.
- refresh(): make rotation atomic: `updateMany({ where: { id, revokedAt: null }, data })`
  and fail if count is 0, so two parallel refreshes cannot both succeed.
- A manual or leave row without checkInAt makes a later app check-in return
  ALREADY_CHECKED_IN via P2002. Return a clearer code (ATTENDANCE_ALREADY_EXISTS).
- Access tokens carry role/branch for 15 min even if the user is deactivated. Acceptable for
  the demo; record it in DECISIONS.md.

## After fixing
Run lint, typecheck and `npm test`, paste the real output (suite and test counts) in
HANDOFF.md, push, then STOP. Reviewer will re-check and then say "D2 go".

---

# Review round 4 (commit 36ee235): D1 APPROVED

Verified in the diff: mock_flag now reads the raw `obj` value, self-approval blocked in verify,
bulk-verify and manual, check-out resets verification and audits it, rejected rows cannot check out,
future manual dates blocked, reason min 10, trust proxy added, magic-byte checks, orphan upload
cleanup, atomic refresh rotation, clearer ATTENDANCE_ALREADY_EXISTS.
(Reviewer still could not run jest locally; results above are from HANDOFF.md.)

## D2: HOLD
Do NOT start D2 yet. The owner has a Figma design for the UI. D2 will be built to match it.
Wait for a "D2 go" that includes the Figma link and any design notes.

---

# Review round 5: Figma checked, D2 GO

Read `docs/07_DESIGN_NOTES.md` first. It is the UI source of truth (tokens, layout, rules).

## What the design covers
Only M3 (staff home) and W1 (dashboard) are designed, plus a feature flow map. Build every other
screen in the same style from the tokens. Use the flow-map screen numbers (M1-M12, W0-W10).

## Data must match the design: update the seed (idempotent, run twice)
OWNER DECISION: the city is PUNE, not Indore. The "Indore branch", "MP 09" plates and Indore text in
the Figma are placeholders. Keep the Pune seed (branches Pune East / Pune West, MH12 plates, Pune
coordinates around 18.52, 73.86) and the branch names from the API, never hardcode a city.
Take only these things from the design:
- School names: Anuj School, Silver Oak Academy, Indore Central School -> rename to "Pune Central School",
  Lotus Valley School, Sunrise Public School, Greenfield Academy, Vidya Niketan, Horizon International,
  Sharda Vidya Mandir, Little Steps School. 5 schools per branch.
- Buses per school like the design (3,3,2,2,2,2,2,2,1,1 = 20 buses). Keep exactly one driver per route so the
  leave-gap demo works. Staff names Indian, include "Ravi Sharma" (driver), "Imran Khan", "Mahesh Verma".
- Seed documents so the alerts work: Ravi Sharma's licence overdue, a bus insurance in 3 days and one in
  14 days, Imran Khan licence in 7 days, Mahesh Verma licence in 22 days (relative to the seed run date).
  Keep the demo shift 06:30-14:30 (the design's 07:00-09:30 would be marked HALF_DAY by the <4h rule).
- One month of attendance history and a few attendance rows today (some PENDING) so W3 has data.
Fees: keep the Preview approach from docs/07 for now (owner will decide later whether to hide them).

## D2 scope (backend + web). New API is needed, D1 has none of these:
- `GET /dashboard/summary` (role-scoped): staff present/total, pending verifications, leaves today,
  docs expiring in 30 days, school list with buses and staff counts, document alerts. No fee data.
- `GET /schools`, `GET /schools/:id/overview` (routes, buses, staff). Students/Fees tabs hidden or Preview.
- Everything else from docs/06 D2: W0 login with quick demo buttons, W1, W2, W3 (selfie modal, bulk approve,
  reject with reason, manual attendance), geofence settings (map pin + radius slider), branch switcher.
- Set up next-intl with en/hi/mr, the language switcher, and fonts from day one.
- assertBranchAccess on every new entity route, with tests.

## Rules
Follow the tokens exactly, no new colours. No hardcoded user-facing strings. Run lint, typecheck, test,
paste real output in HANDOFF.md, push, then STOP. Reviewer will say "D3 go".

---

# Review round 6 (commit 5426f47): D2 APPROVED with 4 fixes, then D3 GO

Good: tokens match the design, 3 locale files with identical key sets (157 each), Devanagari font via
@fontsource, branch switcher only for Main Admin, supervisor redirected away from blocked pages,
dashboard/schools use assertBranchAccess, preview data isolated in one file, idempotent Pune seed.
Reviewer limits: could not install web deps or run jest here, so lint/build/test results are from HANDOFF.md.

## Fix first (small, do these at the start of the D3 work, one commit)
1. Refresh-token race (real bug). `apiFetch` calls `tryRefreshToken` per failed request. Pages fire several
   requests in parallel (attendance page loads list + users). When the 15-min access token expires, request A
   rotates the refresh token, request B then sends the OLD token, gets 401, and the code calls
   `setStoredAuth(null)`, which logs the user out in the middle of the demo. Make refresh single-flight
   (one shared in-flight promise; other requests await it and retry with the new token) and only clear the
   session if the refresh itself fails. Add a unit test: 3 parallel 401s cause exactly 1 refresh call.
2. `apps/web/tsconfig.tsbuildinfo` is committed. `git rm --cached` it and add `*.tsbuildinfo` and
   `next-env.d.ts` handling to .gitignore.
3. Align the API with the owner's permission table (flow map): Supervisor has NO access to Dashboard/Schools.
   Remove 'SUPERVISOR' from the `@Roles` of `GET /schools` and `GET /schools/:id/overview` (client-side
   redirect alone is not security). Add a test that a supervisor gets 403.
4. Document alert severity: design shows every non-overdue alert (3, 7, 14, 22 days) in amber. Map
   `daysRemaining < 0 => danger`, `0..30 => warning`. Also filter the `documents` query by owner ids
   in the DB query instead of loading all expiring documents and filtering in memory.

## Notes for DECISIONS.md (add, do not fix now)
- Tokens live in localStorage (XSS exposure). Accepted for the demo; consider httpOnly cookies for production.
- Hindi/Marathi strings are machine-quality; a native speaker must review them before the client demo (D8).
- Deploy: NEXT_PUBLIC_DEMO_MODE (web) and DEMO_MODE (API) must be set together.

## D3 GO: Staff PWA at /staff (mobile-first), following docs/07_DESIGN_NOTES.md
Screens M1 Login, M2 OTP, M3 Home, M4 Selfie, M5 Submitted, M6 Errors, M7 History, M11 Me (with the
EN | हिं | मरा switcher). Leaves/Salary tabs stay as "coming soon" cards until D4/D5. Bell (M12) can be a
disabled Preview until D4. Requirements:
- Use the same token CSS variables. 56px primary button, 54px tabs, min font 14 body / 12 tab labels.
  Do not draw a fake status bar or home indicator.
- M3 button states: OUTSIDE AREA (disabled, shows distance) / CHECK IN / CHECK OUT / DONE, plus a status chip
  (Pending / Approved / Rejected + reason). Data from `GET /attendance/today` and `GET /auth/me`.
- Distance shown live on the client with Haversine is UX only; the server decides.
- Camera: `getUserMedia({ video: { facingMode: 'user' } })`, live capture to canvas -> JPEG blob (<= 5 MB,
  scale to ~1024px wide), NO file input. Stop the stream tracks on leave. Friendly errors for denied/no camera.
- GPS: `watchPosition` with `enableHighAccuracy`. If accuracy > 50 m show M6 "weak GPS" with Retry (server limit is 50).
- `device_id`: random UUID stored once in localStorage. `idem_key`: generate once per punch attempt and REUSE it
  on retry of the same attempt (new key only for a new attempt). `mock_flag`: the browser cannot detect mock
  GPS, send false and record that limit in DECISIONS.md.
- DEMO helper (needed because real GPS will not be inside the Pune school geofence on the demo day): when
  NEXT_PUBLIC_DEMO_MODE=true show a clearly labelled "Demo location" control with two options: "At school
  gate" (uses the assigned geofence centre) and "Outside area" (a point ~500 m away). Label it with the
  Preview pill, hide it completely when NEXT_PUBLIC_DEMO_MODE=false, and note in DECISIONS.md that the SERVER
  still validates distance, accuracy and time exactly as before (this only replaces the browser GPS reading).
- PWA: `manifest.webmanifest` (name, theme colour #1d4ed8, standalone, 192/512 icons), simple service worker is
  optional; no offline queue. Camera and GPS need HTTPS or localhost; document how to test on a phone
  (tunnel or deployed URL) in HANDOFF.md.
- Verify end to end: staff check-in on /staff appears in the admin /attendance queue; outside area is blocked
  with the server error shown in the selected language; rejected record shows the reason in M7.
- Tests for the pure logic (distance/state machine, idem-key reuse, refresh single-flight). Run lint, typecheck,
  test, build, paste real output in HANDOFF.md, push, then STOP.
