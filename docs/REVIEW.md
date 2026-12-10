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
