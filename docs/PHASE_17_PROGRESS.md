# Phase 17 progress (resume point)

Status: FINISHED on 22 Dec 2026. Results: docs/16-test-reports.md, docs/17-security-assessment.md, docs/18-performance-reports.md. Nothing below is left to do in phase 17. History: read this file first, continue at the first unchecked step, and update it after every step.
Write results only after a test really ran. Mark what cannot run as `Blocked`, with the reason.

## Limits
- No commit and no push without the owner's word.
- Do not touch the databases `DentErpDevDb`, `DenttagDevDb`, `DenttagUxQa`, or the four old `YB_Test_*`.
- Real Paymob keys are entered by the owner only.

## How to run
- Backend: `cd backend; export TEST_SQLSERVER='Server=(localdb)\YallaBrokerDev;Integrated Security=True;TrustServerCertificate=True'; dotnet test tests/<Project> --no-build --nologo`
- Real API for Playwright: load `.env`, set `SQL_SERVER_CONNECTION_STRING` to a new temporary database `YB_E2E_<date>`, run `dotnet run --no-build --project backend/src/Platform.Api --no-launch-profile` on port 5080. Afterwards stop it and drop only that database.
- Playwright: `cd clients/apps/web; npx playwright test`

## Baseline before Phase 17 (2026-12-22)
Backend 196 passed (72 unit, 88 integration, 36 security). Core 24, UI 10, web 27, mobile 20. Playwright 78 passed, 0 skipped.

## Steps
- [x] 1. Map SC-01..SC-11 (`docs/06-rtm.md`) to existing tests; list the gaps here
- [ ] 2. Real-API E2E for the missing scenarios (web), plus mobile where it can run
- [ ] 3. Isolation attack suite (SC-10): API, files, SignalR, AI webhooks, VIP units, Summary Only counts, WhatsApp, price-sheet formulas and rollback
- [ ] 4. OWASP ASVS / API Top 10 / MASVS review, dependency audit; fix critical and high findings
- [ ] 5. Billing stage B4: checkout -> webhook -> active plan, EG/SA/AE/other
- [ ] 6. k6 load tests: API, search, large tables, SignalR, uploads
- [ ] 7. Accessibility: axe, keyboard, RTL/LTR, desktop/tablet/mobile
- [ ] 8. Write docs/16-test-reports.md, 17-security-assessment.md, 18-performance-reports.md; update MASTER_PROJECT_PLAN.md
- [ ] 9. Final run of every suite

## Findings and notes
- Step 3 started: `EndpointAttackSweepTests.cs` attacks every mapped endpoint. No data leak found. It found 8 routes that answered 500 on bad input. Fixed: `GlobalExceptionHandler` maps unreadable requests to 400, `IsSupported(null)` returns false, null lists are checked in the validators.
- Step 1 result: SC-01..SC-11 all have backend integration tests. In the browser on the real API: SC-01, 02, 03 (developer side) and 09 are covered. MISSING in the browser: SC-03 (brokerage sees it), 04, 05, 06, 07, 08, 11.
- npm audit: 11 high, all from `plist` in the Expo build tools (not shipped to users). The offered fix downgrades Expo, so it was not taken. NuGet: no known vulnerability.
- Android emulator, Maestro and Java are not installed here, so Maestro flows are `Blocked` on this computer.
- One slow request (8 s) on `GET /developer/units/{id}/history` was seen once and not explained. Watch it in the load test.
- Step 2 started: `clients/apps/web/e2e/business.spec.ts` covers SC-03..08 and SC-11 on the real API (temporary database `YB_E2E_P17`, drop it when done).
- E2E API of 22 Dec: PowerShell loads `.env`, DB `YB_E2E_P17` on `(localdb)\YallaBrokerDev`, port 5080. Run `npx playwright test business`. State: SC-03/04 pass. SC-05 fails after the owner clicks "Take over from AI": the composer does not appear (checking if it is the app or the test). SC-06..08, 11 written, not reached yet.
- k6: use the Docker image `grafana/k6` (already pulled); the API is `http://host.docker.internal:5080` from the container.
- Fixed (SC-05): an employee could not take over a chat when any message, such as the AI's reply, arrived after the page loaded (409). The version now only guards a colleague's takeover. Regression check in `ChatAndAiWebhookTests` (takeover with an old version).
- Fixed: a request the caller cancelled is logged as 499, not as a server error 500.

## Owner's brief (22 Dec 2026): follow it in this order. It replaces the step list above; work already done there still counts.
Goal: check the whole project, fix it and make it ready to deploy. Talk to the owner in simple Egyptian Arabic.

Rules
- Read `.agent/rules/project-standards.md`, `backend/AGENTS.md`, `clients/AGENTS.md` first. Project rules win over a skill; for tests, `testing-qa` is the reference.
- Keep the owner's uncommitted changes. No commit or push until the owner says so.
- Never use production databases, keys or services. Backend tests run on SQL Server through **Testcontainers.MsSql** with Docker on (leave `TEST_SQLSERVER` unset).
- Never print a password or secret; write the variable's name only.
- Do not change the design's look; write look problems as suggestions.
- Fix clear, safe problems. Ask before anything that deletes data, changes how the product works, or needs an account or money.
- Use `superpowers:systematic-debugging` before a fix, `superpowers:test-driven-development` for new code, `superpowers:verification-before-completion` before saying done.
- Do not use any `neon*` skill or `postgres-best-practices`. For a skill from `C:\Users\SHARF\.claude\skill-repos`, tell the owner its name and why before installing it.
- After each stage write a short summary, then go on.

Stages
- [ ] 1 Baseline: build and all existing tests; record passed, failed, skipped. `Platform.IntegrationTests` failed in the owner's last run for an unknown reason: find the cause and fix it first. Confirm `Platform.SecurityTests`.
- [ ] 2 Security, skill `security-before-deploy`: every item, with focus on sign-in and permissions, IDOR and RLS, forms and file uploads, prices, payment and the Paymob webhook, secrets in the code and in git history, vulnerable packages. Each item: sound / fixed / missing, with evidence.
- [ ] 3 Tests and QA, skill `testing-qa` (its five phases, extend what exists): MSW and NSubstitute missing; Playwright lacks trace, screenshot, desktop/mobile projects and a console-error check; `waitForTimeout` in `clients/apps/mobile/e2e/app.spec.ts`; tests that skip when the API is off must start it themselves on an isolated test database; no component tests for account, developer, onboarding, portal, public, session, team.
- [ ] 4 UX, skills `impeccable`, `ecc-accessibility`, `webapp-testing` (the project's Node Playwright, no waitForTimeout): real browser as visitor, developer, brokerage, limited employee, admin; Arabic and English; mobile, tablet, desktop. Journeys, errors, loading, empty, retry, RTL, cut text, sideways scroll, contrast, keyboard. Same for the mobile app as far as possible.
- [ ] 5 Speed and clean code, skills `ecc-react-performance`, `finding-duplicate-functions` (by searching directly: no jq, no subagents): Lighthouse on a production build, mobile and desktop; JS size; slow or repeated queries (N+1). Numbers before and after. Merge only safe duplicates that have tests; list the rest.
- [ ] 6 Usage measurement, skill `product-tracking-audit-current-tracking`: what is measured, what is missing, the main events to add without personal data. Install no tracking before the owner agrees.
- [ ] 7 Final: `code-review` skill on all changes, then dotnet test, vitest, playwright, mobile tests, typecheck, lint, build. Goal: 0 failed, 0 skipped, 0 console errors. Untestable = "Blocked" with the reason.
- Also still part of phase 17: the 11 scenarios, billing stage B4, k6 load tests, docs 16, 17, 18.

Final report: verdict in two lines (ready or not, and what blocks it); table (area, state, fixed, missing); problems from worst to least with their place in the code; test numbers; what the owner must do; commands before every deploy. Do not use `security-after-deploy` yet.

### Stage 1 log (22 Dec)
- `Platform.IntegrationTests` on Docker as it was: 91 passed, 0 failed, 0 skipped. The owner's failure did not come back. The last failure known on this PC was the new attack sweep comparing report timestamps (fixed); Docker being off could not be proved or ruled out.
- Found: these tests used SQLite unless `TEST_SQLSERVER` was set, and each class started its own SQL Server. Now every API test uses real SQL Server, one shared container (`tests/Shared/SqlServerTestDatabase.cs`).
- `npx vitest run` from `clients/` failed 34 tests (it ignored each package's settings and picked up Playwright files). Added `clients/vitest.config.ts`: 61 passed.
- Mobile Jest: 20 passed.
- `e2e/business.spec.ts`: SC-03 to SC-07 pass. SC-08 (stops at opening the Plans tab: "Add Rule" not found, look at the tab and plan selectors) and SC-11 not yet.
- `Platform.SecurityTests` on Docker, all on real SQL Server: 36 passed, 0 failed, 0 skipped.
- `e2e/business.spec.ts`: 6 of 6 pass, so SC-03 to SC-08 and SC-11 are proved in the browser on the real API. Typecheck clean.
- Left in stage 1: unit tests result, full Playwright run, lint, production build.
- Unit tests 72 passed. Production build passes. Stage 1 left: full Playwright run and lint result.

### Stage 2 log
- Sound: git history (17 commits: no `.env`, key files or known key formats), `.env*` ignored, NuGet has no known holes, npm production tree of the web app and the whole workspace: 0 critical, 11 high, all under Expo build tooling (`plist`, `xcode`).
- **HIGH, being fixed: SSRF.** `ChatValidators.cs` (OutboundWebhookUrl) accepts `http://localhost...`, `http://127.0.0.1` and `https://<private address>` in production, and `OutboundWebhookDispatcher` calls it with a plain client. Fix: refuse private, loopback and link-local addresses at connect time (after DNS), no redirects, loopback only in Development. Test first.
- To decide: `AllowedHosts` is `*`; no `UseHttpsRedirection`; no Content-Security-Policy for the web app.
- **Stage 1 finished**: unit 72, integration 91, security 36, web and packages 61, mobile Jest 20, Playwright 84 on the real API. 0 failed, 0 skipped. Build and typecheck pass (check the lint result again).
- SSRF fix written: `Platform.Shared/Security/PublicAddressGuard.cs`, used in `ChatModuleRegistration`, validator tightened. Tests: `OutboundWebhookTargetTests` (5 failed before the fix). NEXT: confirm they pass, then the rest of stage 2.
- SSRF tests pass (unit 94). Lint clean.
- The "test host crashed" message of 07:42 was my own 80 s limit on the command, not a fault: the Windows log has no testhost crash in 3 days. Do not put `timeout` around `dotnet test`, and grep for `Aborted|crashed` as well as `Passed!`.
- NEXT: result of the full integration run with the SSRF fix, then the rest of stage 2 in the order of the `security-before-deploy` list.
- Stage 2 checks already read in the code, sound: PBKDF2 210,000 rounds (`PasswordHashingService.cs:22`); JWT issuer, audience, key, lifetime, 15 s skew (`IdentityModuleRegistration.cs:125`); cookies HttpOnly, Secure, Lax (`EndpointHelpers.cs:28`); double-submit CSRF; lockout and MFA; rate limits per user or address, 20 a minute for credentials; forwarded headers only from listed proxies; CORS with exact origins; OpenAPI and docs in Development only; Paymob sandbox refused in Production (`BillingModuleRegistration.cs:31`); constant-time HMAC (`PaymobOptionsAndHmac.cs:94`); no SQL built from user text.
- Still to check in stage 2: a test that Production refuses dangerous settings; MFA challenge token refused as an access token; MFA required for admins?; list of public routes with reasons; uploads; Paymob amount, currency, order and replay; formula injection; SignalR hubs; employee privilege and mass assignment; logs without secrets; CI secret and package scan; compose ports and `sa` login; backups; SQL Server edition; `AllowedHosts`, HTTPS redirect, CSP.
- In progress: `Platform.Api/Startup/ProductionSettingsGuard.cs` (empty stub) and `ProductionSettingsGuardTests`: outside Development the server must refuse example secrets, `sa`, `AllowedHosts=*`, a non-HTTPS web address, insecure cookies and the SQLite test switch. Call it first in `Program.cs`.
- Integration with the SSRF fix: 91 of 91. Production settings guard done and called first in `Program.cs` (12 cases failed before, unit now 107). Owner action: set `AllowedHosts` in production.
- Proved on the real server: Production start refused with example settings (names only, no values). MFA challenge token refused as an access token (`IdentityModuleRegistration.cs` OnTokenValidated). Paymob: server price, HMAC, amount, currency, order, duplicates, refunds, sound and tested; a test of two webhooks at the same moment is missing.
- To decide by the owner: MFA is optional for platform admins (suggest making it required).
- Checking now: `ChatHub.JoinConversation` and `OnConnectedAsync` check the company but not the employee's chat permission, so an employee without `chat.view` may receive live messages.
- Confirmed gap (MEDIUM): the HTTP chat API scopes by permission and assignment (`ChatConversationService.cs` near 1030), the hub only by company. Fix the hub with the same rule, test first with a real SignalR client.
- Test written: `LiveChatAccessTests` (SignalR client package added to the integration tests). Fix to make: `ChatHub.JoinConversation` must use `IChatConversationService.GetConversationDetailAsync(...).IsSuccess`.
- **Fixed (MEDIUM): live chat.** `ChatHub.JoinConversation` now uses the API's own rule. `LiveChatAccessTests` failed before and passes after.
- **RESUME HERE (stage 2, usage limit reached):**
  1. Run the whole integration and security suites again: they have not run since the production guard, the hub change and the new SignalR.Client package (only unit 107 and `LiveChatAccessTests` did).
  2. Add a test of two Paymob webhooks at the same moment.
  3. Then the rest of "Still to check in stage 2" above, except the items already ticked off here (production guard, MFA token, Paymob, hubs).
- Clean up at the end: drop the database `YB_E2E_P17` on `(localdb)\YallaBrokerDev` (made by this work), delete the auto-resume cron job. No API is running now.
- Sound: CSV exports neutralise formulas (`CommissionRecordService.cs:646`, `EnterpriseReportsService.cs:337`, `SponsoredSlotService.cs:568`); uploads check size, allowed type and first bytes on the server after upload (Catalog, Chat, Crm); local storage routes exist only with local storage and need a signed link; no password, token or code in logs (only the first admin's email, `DatabaseStartup.cs:100`); employees cannot raise their own rights (`TeamManagementService.cs:188,539,575`, tested).
- To fix: CI has no package or secret scan and no `permissions:` limit (`backend-ci.yml`, `clients-ci.yml`). Owner actions: SQL Server Developer edition and `sa` are for development only; no backup or production deployment files exist yet (phase 18).
- CI: package vulnerability checks and read-only permissions added (both commands tried locally: 0 vulnerable NuGet packages, 0 critical npm). Secret scan in CI: suggest GitHub's own secret scanning to the owner. HSTS is on; the HTTPS redirect and the web app's Content-Security-Policy belong to the hosting set-up (phase 18).
- **Integration after every fix: 92 of 92 (22 Dec, 2 m 58 s).**
- Written, not run yet: two tests in `BillingEntitlementsApiTests.cs` for webhooks at the same moment.
- **Security after every fix: 36 of 36 (22 Dec).**
- Stage 3 started. `clients/e2e/test-api.ts` (new) starts the real API on port 5081 with its own SQL Server container and random passwords, and removes both. `apps/web/playwright.config.ts` uses it, so no web test skips itself. `apps/web/e2e/test.ts` (new) fails a test on any console error. Next: first full Playwright run, then the same for the mobile app, projects desktop + mobile, component tests, MSW decision.
- Component tests written for account, session, public, portal, onboarding, developer and team with MSW helpers in `apps/web/src/test`. Next: `npm i -D msw -w @yallabroker/web` after Playwright ends, then run them. Site icon added (Playwright found /favicon.ico 404).
- **Fixed: live connections in local runs.** `apps/web/vite.config.ts` passed `/api` to the API but not `/hubs`, so live chat and notifications answered 404 (found by the new console check). Production must pass `/hubs` with WebSockets too (add to the deployment notes).
- **Web component tests: 101 of 101 across all projects (22 Dec, were 61); MSW 3 installed.** Playwright is running again with the console check (first run: 23 passed, 43 failed only on console errors, 18 did not run).
- **Fixed (HIGH, function): live chat and notifications never connected on the web, also in production.** The browser did not send the CSRF header with the SignalR negotiate request, so the API answered 403. New `packages/core/src/hub.ts` sends the current headers for both hubs; `hub.test.ts` failed before.
- Playwright second run: 64 passed, 4 failed (3 on that 403, 1 `kit.spec.ts` pill animation timing), 16 did not run. Running again next, then the page sweep for pages never checked (marketplace, crm, chat, commissions, knowledge, reports, billing, admin pages, limited employee).
- **Fixed (HIGH, function): a chat message could be refused with 409 when both sides wrote or read at the same moment.** `Chat/Application/ChatConflictRetry.cs` starts the save again on fresh data for sending, reading, escalation, handback, closing and the AI's reply. `ChatConcurrencyTests` failed before, all 6 chat tests pass after.
- Playwright third run: 71 passed, 3 failed (that 409, and two tests with errors they cause on purpose, now named), 12 did not run. `business.spec.ts` ends with a layout and accessibility check of every page of developer, broker and admin in both languages. The mobile app's tests use the automatic API too (not run yet). Run integration and security again after the chat fix.
- **Fixed (MEDIUM, security): live connections outlived the session.** A deactivated employee with an open page kept receiving chat. Both hubs now close when the access token ends (`CloseOnAuthenticationExpiration`), and the web client renews its session and connects again (`packages/core/src/hub.ts`). Tests: `LiveChatAccessTests` (2 cases failed before), `hub.test.ts`.
- **Fixed (MEDIUM, security): the account lockout could be passed by guessing in parallel.** Of 5 wrong passwords at the same moment only 1 was counted, and a user who signed in from two places at once got 409. `Platform.Infrastructure/Persistence/ConflictRetry.cs` (shared with chat) is used by login, two-step sign-in and refresh. `SignInConcurrencyTests` failed before.
- **Mobile browser tests: 4 of 4 with the automatic API (22 Dec), no skip, no fixed wait.** Config renamed to `playwright.config.mts`, `e2e/package.json` marks the folder as modules.
- Low, to report: a two-step code can be used twice within its 30 s window (ASVS asks for once; needs a new column); the two-step sign-in and the security doc promise limits shared through Redis, but the rate limit counts per server.
- B4: `apps/web/e2e/billing.spec.ts` written (EG, SA, AE, DE; 1440, 768, 375 px; pay, signed webhook, active badge). First run in progress together with the full suite and the integration suite.
- **Integration 99/99, Unit 107/107 (22 Dec, after the sign-in, chat and hub fixes).**
- **Repeated code merged (identical bodies only, behaviour unchanged):** web `formatClock`, `initialsOf` -> `packages/core/src/format.ts` (with tests); server `HasPermissionAsync` (6 copies) -> `PermissionEvaluatorExtensions`, `TryGetCompanyCaller` (3) -> `TenantContextExtensions`, PDF/image signature check (4 copies) -> `AllowedFileRules.MatchesMagicBytes`. Suggestions only: `formatFileSize` (1 or 2 decimals), `TrimTo`/`TrimOptional` in domain classes, `S3 PresignedUrlResult` = `ObjectPresignedUrl`, demo helpers.
- **Step 7 (usage measurement) done:** `docs/19-usage-measurement.md`, `.telemetry/current-state.yaml`. No tracking tool exists; nothing installed; the owner decides.
- **Fixed (MEDIUM, wrong numbers): the mobile app counted clicks on paid Launch Boost adverts but never their views**, so the click rate shown to the admin was too high. `apps/mobile/src/app/(tabs)/marketplace.tsx`; test in `test/app.test.tsx` failed before. Mobile Jest 21/21.
- **Owner decision (countries):** the web and mobile application form always registers an Egyptian company (`packages/core/src/onboarding.ts`, `COUNTRY`), and verification papers are listed for Egypt only (`IdentityDbContext` seed). The landing page still shows SAR, AED and USD prices to visitors of other countries. A company registered through the API with another country can be approved with no papers. Decide: open other countries (needs their list of papers) or launch in Egypt only and refuse others on the server.
- Web Playwright full run 4 (22 Dec): 85 passed, 4 failed, 5 not run. Causes were in the tests: papers per country, and the lead form submitted before its lists loaded. Both corrected; `billing business` running again.
- **Fixed (LOW, sandbox only): two test payments in the same minute.** The simulated Paymob number came from the clock part of the GUID, so the second payment was ignored as a duplicate. `PaymobCheckoutService.SimulateSandboxSuccessAsync`; test `SandboxPayments_OfTwoCompaniesInTheSameMinute_AreBothConfirmed` failed before. Real payments use Paymob's own number. Payment tests 12/12.
- **Fixed (LOW): quick steps on a commission or a deal were refused as "modified by a colleague"**, because the page still held the old version. Web and mobile now keep the buttons closed until the record is reloaded. Tests in `CommissionsPage.test.tsx` and `CrmDealsPage.test.tsx` failed before.
- Web `billing business` run (22 Dec): 9 passed, 4 failed, 3 not run; the causes are the two points above. Next: run it again, then the full suite.
- **Load test written:** `npm run test:load -w @yallabroker/web` (`apps/web/load/`): own SQL Server container, 50,000 units, 50,000 leads, 5,000 messages, then k6 for 40 s with 50 reads/s, 200 open chats, 2 messages/s, 2 sign-ins/s and an upload of 1,000 prices every 4 s. Target from `docs/15`: p95 < 300 ms. Raise the reads with `LOAD_RATE`.
- **Speed, first findings (22 Dec, this PC runs k6, the API and SQL Server together, 12 threads).** Causes found from the query plans, then fixed: (1) the isolation rule of units looked its project up inside an OR, one unit at a time → migration `CatalogFasterUnitIsolation` with the same conditions written as a join (415 → 53 ms to count 50,000 units for a broker, 68 → 16 ms for a developer); (2) project cards loaded every unit to find the lowest price → grouped in SQL, and only for the page shown; (3) unit lists sorted complete rows → only IDs are sorted; (4) admin overview loaded every lead and unit status → counted in SQL; (5) lead lists searched twice → the count is skipped when the page is not full. Tests: `Search_ShouldSortAndCountTheSameOnEveryPage`, a project-grant case and `RollingBackTheFasterUnitRule_…` in `CatalogVisibilityRlsTests`. Security 37/37.
- Load targets now follow NFR-01/NFR-02 of `docs/04-prd.md`. `LOAD_RATE=0` measures each page alone. Raw output of every run: scratchpad `t/load*.txt`, `t/alone*.txt`.
- **Isolation rule, final wording:** `LEFT JOIN` of the project with the exact V2 conditions (first try, an inner join, used 4 times the processor for developers). Capacity on this PC: 10 page reads/s + 367 open chats (500 were asked for; the test opened them all at once and the network refused some, corrected afterwards by spreading them over 5 s, so use the final run's numbers) + 2 messages/s + 2 sign-ins/s + uploads → 0 errors, 14 of 20 measures inside the targets; at 25 reads/s the processor is full and pages take seconds. **NFR-01/NFR-02 with 500 busy users are therefore not proven**; repeat on the real hosting (phase 18), database on its own server. Still above target at 10/s: unit search with text or the last page (839/758 ms, target 400), lead search among 50,000 leads of one company (570/300), developer units (350/300), pipeline (371/300).
- Billing in four countries and SC-03 to SC-08 and SC-11 pass in the browser (22 Dec, `billing business`). The sweep over every page of the developer, broker and admin found accessibility problems on 14 pages (heading order, an unnamed select, tables the keyboard could not scroll, pale text): fixed without changing the look. Vitest 111/111.
- The console-error check is now shared (`clients/e2e/test.ts`) with the mobile app's browser tests. The web scenarios also run at phone width (project `phone`).
- **Browser tests, 22 Dec evening:** every page of the developer, broker and admin is sound in Arabic and English at 3 widths (`business.spec.ts` 8/8). Full run before that: 103 passed (including every scenario at phone width), 1 failed (sign-in waited only 5 s under load, plus one heading), both repaired. English texts left in Arabic pages (system health, webhook list, campaign table, date filter, close and remove buttons) are translated.
- Next: UX pass (screenshots, keyboard, touch size), Lighthouse on the production build, code review, final run, documents 16/17/18.
- **UX pass and Lighthouse done.** Home on a phone: SEO 83 -> 100, first paint 1.9 -> 0.9 s, performance 87. Arabic server texts: `packages/core/src/copy/serverTexts.ts`. Design ideas are suggestions only (see the final report).
- **Code review done (22 Dec).** Four problems fixed, each with a test that failed before: AI top-ups at the same moment (`PurchasedBalance` is a concurrency token); project and seat limits with requests together (`Platform.Infrastructure/Persistence/CompanyLock.cs`); Paymob refunds sent as their own transaction; the admin now sees the pushes and pinned post a customer paid for (migration `PaidPinnedPost`, web and mobile). **Integration 109/109.**
- Full web run before these fixes: 99 passed, 2 failed, 4 did not run (sign-in and saving a team took more than 5 s while other work ran on the PC). Mobile browser 4/4.
- NEXT: final run from scratch with nothing else running, last load run at LOAD_RATE=10, documents 16/17/18, clean-up.
- **Written while the final run was going (22 Dec):** `docs/17-security-assessment.md` (34 sound, 8 partial, 5 missing, 3 unchecked = 76%; code has no known open critical or high problem; deployment NO-GO for four hosting items). Phone app business scenarios drafted in the scratchpad `business.spec.ts`: after the final run ends, copy to `clients/apps/mobile/e2e/`, run `npx playwright test` in `apps/mobile`, tsc and eslint. SC-03..08 and SC-11 are otherwise proven on the web only.
- NEXT: read `t/f-*.txt` (task `bzg2qs0tn`), mobile scenarios, documents 16 and 18 (load numbers only from `f-load.txt`), update `06-rtm.md`, the master plan and the Paymob plan, clean-up.
- **Final run, first pass (22 Dec, `t/f-*.txt`):** build 0 warnings; Unit 107/107; Security 37/37; Integration 109/109; typecheck, eslint, web build clean; Vitest 118/118; phone Playwright 4/4. NOT all green: Jest 19/21, web Playwright 100 passed, 1 failed, 4 not run; load far slower than before (p95 up to 2.7 s, one message refused with 409).
  - Jest: a fault in two tests (they waited for one answer, then read another request's data at once). Corrected in `apps/mobile/test/app.test.tsx`; must be run again.
  - Web: saves took 5-8 s in the server while the processor was at 95-100% (4 Chromes at once; SQL Server used little). Alone, the same file passes 8/8 and an invitation takes 0.8 s. Being checked: the same run with `--workers 2` and a watch on database waits (`t/v-*.txt`, script `t/watch.sh`).
  - Chat 409: 81 messages into one single chat; the 12 attempts of `ConflictRetry` ran out while the server was saturated.
- **All green (22 Dec):** Jest 23/23 (`t/i-jest.txt`), web Playwright 105/105 with 2 browsers (`t/v-web.txt`; 4 browsers filled the processor, so `playwright.config.ts` now has `workers: 2`), phone Playwright 10/10 (`t/m8.txt`) with the new `apps/mobile/e2e/business.spec.ts` (SC-03..08, 11). Lint and types clean.
- **Fixed (phone app): open tabs kept old data for ever.** Coming back to a tab or to the app now reloads data older than 30 s (`apps/mobile/src/session/useFreshData.ts`, `test/freshData.test.tsx`, SC-07 failed before).
- Load, last run (`t/h-load.txt`): 500 chats open, 0 errors, 8 of 20 measures in target. Pages alone (`t/h-alone*.txt`) are faster than before the work, so no regression. The database-wait watcher never worked: its empty output proves nothing.
- NEXT: documents 16 and 18, `06-rtm.md`, master plan, Paymob plan, drop `YB_E2E_P17`, delete cron `04fdb308`, final report.
- **Finished:** documents 16, 17, 18, RTM, master plan and Paymob plan written; `YB_E2E_P17` dropped; the automatic resume was removed.
