# YallaBroker — Multi-Region Geo-Pricing & Paymob Payment Execution Plan (Handoff-Safe)

> **Last Updated:** 2026-12-22  
> **Architecture Baseline:** ASP.NET Core (`.NET 10 LTS`) + **Microsoft SQL Server 2022 (`EF Core 10` + `RLS` + `ROWVERSION`)** + React 19 / Tailwind CSS v4 / Base UI (`Spatial Architectural Studio`) + Expo React Native (`Shared Monorepo`) + **Paymob Unified Checkout (`Intention API` + `HMAC-SHA512` Webhooks)**.  
> **Skills Required (Read before continuing):** `aspnet-core-clean-code`, `react-tailwind-clean-code`, `taste-design-frontend`.

---

## 0. Non-Negotiable Rules (MUST BE RESPECTED IN EVERY STAGE)

1. **Marketing Anchor Rule (ZERO Double Discount):**
   - The `ActualAmount` values below are **ALREADY the final post-discount price** billed via Paymob.
   - `DisplayOriginalAmount` is **strictly a cosmetic strikethrough UI anchor** (`~ActualAmount / 0.75`) paired with the `-25%` Launch Offer badge.
   - **NEVER** subtract 25% from `ActualAmount` anywhere in backend checkout, invoices, or webhooks!
   - Minor units sent to / verified against Paymob are ALWAYS `(long)Math.Round(ActualAmount * 100m, MidpointRounding.AwayFromZero)` (piasters / halalas / fils / cents).
2. **Strict 4-Region Geo-Pricing & `INTL` (`USD`) Fallback:**
   - `EG` -> `EGP`, `SA` -> `SAR`, `AE` -> `AED`, **any other country / unknown -> `INTL` (`USD`)**.
   - **Resolution Priority:**
     1. Authenticated approved company with KYC `CountryCode` -> **LOCK** to that verified `CountryCode` (prevents VPN geo-arbitrage).
     2. Public visitor -> `CF-IPCountry`, `X-Vercel-IP-Country`, `X-Country-Code` (via `GeoLocationMiddleware`) -> GeoIP fallback.
     3. Optional `?previewRegion=EG|SA|AE|INTL` allowed **ONLY in Development or Platform Admin preview** — NEVER honored during checkout!
     4. Any non-`EG/SA/AE` or unknown -> `INTL` (`USD`).
3. **Server-Side Price Authority (Anti-Tampering):**
   - Clients NEVER send `amount`, `currency`, or `discount` to `POST /api/v1/billing/paymob/checkout`.
   - Clients send ONLY `{ planCode, quantity?, idempotencyKey, targetProjectId? }` (`targetProjectId` is required for a Launch Boost) (plus optional `billingCycle` if annual is enabled later).
4. **0% Sales Commission Platform (`BR-06`):**
   - Zero sales commissions taken on real estate deals. Strictly SaaS subscriptions, seat/AI add-ons, and Launch Boost ad slots.
5. **Automatic `BRK_VIP` -> `Companies.IsPlatformVip = true`:**
   - When a Brokerage completes payment for `BRK_VIP` (verified via signed Paymob webhook), the backend automatically activates `IsPlatformVip = true` (48h Early Access + Verified VIP Badge) via `ICompanyVipActivationBridge`, and writes an immutable `AuditLog` entry.
6. **SQL Server 2022 Adaptation (Project Standard):**
   - Uses **Microsoft SQL Server 2022** schema **`bil`** (`bil.PricingPlans`, `bil.RegionalPlanPrices`, `bil.PaymentTransactions`, `bil.TenantSubscriptions`), `ROWVERSION` concurrency tokens, and **SQL Server Row-Level Security (`sec.BillingIsolationPolicy`)** so Company A can NEVER read or mutate Company B's transactions or subscriptions.

---

## 1. Master 4-Region Pricing Catalog (Single Source of Truth)

### A. Developer Plans (Monthly — `ActualAmount` = Final Paymob Charge)
| PlanCode | EG (`EGP`) | SA (`SAR`) | AE (`AED`) | INTL (`USD`) | Badge |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `DEV_STARTER` | ~~15,200~~ **`11,400`** | ~~3,350~~ **`2,500`** | ~~3,850~~ **`2,900`** | ~~920~~ **`690`** | `-25%` |
| `DEV_GROWTH` | ~~29,300~~ **`22,000`** | ~~6,550~~ **`4,900`** | ~~7,350~~ **`5,500`** | ~~1,800~~ **`1,350`** | `-25%` |
| `DEV_ENTERPRISE` | ~~64,000~~ **`48,000`** | ~~13,300~~ **`10,000`** | ~~14,700~~ **`11,000`** | ~~3,600~~ **`2,700`** | `-25%` |

### B. Brokerage Plans (Monthly — `ActualAmount` = Final Paymob Charge)
| PlanCode | Included Seats | EG (`EGP`) | SA (`SAR`) | AE (`AED`) | INTL (`USD`) | Badge |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `BRK_FREE` | 5 (EG) / 3 (SA/AE/INTL) | **`0`** | **`0`** | **`0`** | **`0`** | `null` |
| `BRK_PRO` | 15 | ~~4,550~~ **`3,400`** | ~~650~~ **`490`** | ~~790~~ **`590`** | ~~199~~ **`149`** | `-25%` |
| `BRK_BUSINESS` | 40 | ~~9,850~~ **`7,400`** | ~~1,670~~ **`1,250`** | ~~1,850~~ **`1,390`** | ~~465~~ **`349`** | `-25%` |
| `BRK_VIP` | 40 + 48h Early Access | ~~15,200~~ **`11,400`** | ~~2,650~~ **`1,990`** | ~~2,950~~ **`2,200`** | ~~732~~ **`549`** | `-25%` |

### C. Add-Ons & Launch Boost Ads (No Strikethrough)
| PlanCode | Type | EG (`EGP`) | SA (`SAR`) | AE (`AED`) | INTL (`USD`) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `ADDON_SEAT_BRK` | AddOn (Extra Brokerage Seat) | `100` | `25` | `30` | `15` |
| `ADDON_SEAT_DEV` | AddOn (Extra Developer Seat) | `150` | `40` | `45` | `25` |
| `ADDON_AI_5K` | AddOn (5,000 AI Messages) | `2,000` | `350` | `390` | `99` |
| `BOOST_QUICK` | LaunchBoost (1-Day Quick Push) | `7,500` | `2,500` | `3,000` | `750` |
| `BOOST_WEEKLY` | LaunchBoost (Weekly Featured + Push) | `20,000` | `6,000` | `7,000` | `1,750` |
| `BOOST_FULL` | LaunchBoost (Full 2-Week Campaign) | `40,000` | `12,000` | `14,000` | `3,500` |

---

## 2. Phased Implementation Tracker (For Seamless Model Handoff)

| Stage | Scope | Status | Verification Gate |
| :---: | :--- | :---: | :--- |
| **B1** | **SQL Server Schema (`bil`), Entities, RLS (`sec.BillingIsolationPolicy`), Migration (`20261222040556_BillingSchemaAndRls`), Idempotent 4-Region Seed (52 regional prices across 13 plans), & `IGeoRegionResolver` + `GET /api/v1/billing/pricing`** | ✅ Completed & Verified | EF Migration + `67/67` Unit + `78/78` non-Docker Integration (`BillingAndPaymobApiTests`) + `15/15` Security + `BillingSqlServerRlsTests` compiled (Docker Desktop off locally — runs on SQL Server 2022 CI/Docker) |
| **B2** | **Paymob Unified Checkout (`POST /api/v1/billing/paymob/checkout`), Strict Constant-Time `HMAC-SHA512` Webhook (`POST /api/v1/billing/paymob/webhook`), Idempotency, Amount/Currency Validation, Sandbox Mode, Auto-`BRK_VIP` Activation, Subscription & Transaction History Endpoints** | ✅ Completed & Verified | Valid/Tampered HMAC (`401`) + Amount Mismatch (`409`) + Duplicate Idempotency (`duplicateIgnored=true`) + KYC VPN Lock (`isGeoLocked=true`) + Zero Double Discount (`1,140,000` piasters) + Auto `Companies.IsPlatformVip = true` + Cross-Tenant `404` |
| **B3** | **Shared Core (`@yallabroker/core/src/billing.ts`) + Spatial Studio Web Pricing & Checkout UI (`Landing Pricing`, `/portal/billing`, `/billing/success`, `/billing/failed`, GitHub Demo Sandbox) + Mobile Billing & Plans Screen (`clients/apps/mobile/src/app/plans.tsx`)** | ✅ Completed (sandbox only) | `typecheck` (4 workspaces) + `eslint` + `vitest` (`Pricing.test.tsx`, `BillingPage.test.tsx`) + `jest` Mobile (`PlansScreen` test) + `Vite` & `Expo Android` builds |
| **B4** | **Full Phase 17 Security, OWASP ASVS/API/MASVS, k6 Load Testing & Playwright E2E (EG/SA/AE/DE->USD + Paymob Checkout -> Webhook -> Active Subscription Badge)** | ✅ Completed (sandbox only) | `billing.spec.ts` (EG/SA/AE/DE, `375px`/`768px`/`1440px`) + `docs/16-test-reports.md`, `17-security-assessment.md`, `18-performance-reports.md` |

### Review of 2026-12-22: what was fixed after B1–B3

- The billing RLS script named a function that did not exist, so the API could not start on SQL Server. The migration was regenerated.
- Plan limits are now enforced: seats, projects and AI messages. A company without a plan gets the entry plan's limits.
- A paid Launch Boost now creates a campaign for the chosen project. Its pushes are sent by a platform admin.
- Refunds, expiry and VIP removal are handled. There is no automatic renewal: each month is a new payment.
- Paying and reading payments need the permission `billing.manage`. Company owners always have it.
- The sandbox cannot run in Production.

### Not verified yet

- No payment was made with real Paymob keys in any region.
- A real refund: the callback format must be checked with Paymob test keys.

---

## 3. Exact Instructions for Next Model (If Picking Up at Stage B3)

1. Read this file (`docs/PAYMOB_BILLING_EXECUTION_PLAN.md`) and check the Status table above.
2. Backend endpoints already live under `/api/v1/billing` (implemented in `backend/src/Modules/Billing/`):
   - `GET /api/v1/billing/pricing` (anonymous or authenticated; returns `{ resolvedRegion, currencyCode, currencySymbol, isGeoLocked, developerPlans, brokeragePlans, addOns, launchBoosts }`; supports `?previewRegion=EG|SA|AE|INTL` in Development / Platform Admin only).
   - `GET /api/v1/billing/subscription` (authenticated company — returns active subscription + plan quotas + VIP flag).
   - `GET /api/v1/billing/transactions` (authenticated company — paginated payment history).
   - `GET /api/v1/billing/transactions/{transactionId:guid}` (authenticated company — polled by `/billing/success` & `/billing/failed` pages; NEVER trust URL query params!).
   - `POST /api/v1/billing/paymob/checkout` (authenticated company — body `{ planCode, quantity, idempotencyKey }`, returns `{ checkoutUrl, transactionId, paymobIntentionId, regionCode, currencyCode, amountCents, isSandbox }`).
   - `POST /api/v1/billing/paymob/webhook` (public — verifies Paymob `HMAC-SHA512` query/body signature using constant-time `CryptographicOperations.FixedTimeEquals` across the 20 standard Paymob fields, validates `amount_cents == ExpectedAmountCents` & `currency == CurrencyCode`, handles duplicate idempotency, activates/extends `TenantSubscription`, and sets `Companies.IsPlatformVip = true` when `BRK_VIP` succeeds!).
   - `POST /api/v1/billing/paymob/sandbox-complete/{transactionId:guid}` (Development/Sandbox ONLY — simulates a signed Paymob webhook callback for local QA!).
3. For **Stage B3**, implement:
   - `clients/packages/core/src/billing.ts` + bilingual copy `clients/packages/core/src/copy/billing.ts`.
   - Upgrade `clients/apps/web/src/landing/Pricing.tsx` to use `GET /api/v1/billing/pricing` with the exact `-25%` strikethrough `displayOriginalAmount`, `actualAmount`, `0% Sales Commission` pill, region badge (`أسعار مصر (EGP)` / `SA` / `AE` / `USD`), and Developer / Brokerage / Add-Ons & Launch Boost tabs.
   - Add authenticated `/portal/billing` page + `/billing/success` & `/billing/failed` return pages (polling `GET /api/v1/billing/transactions/{id}`) + wire GitHub Demo interception in `clients/apps/web/src/demo/demoBilling.ts`.
   - Upgrade Mobile `clients/apps/mobile/src/app/plans.tsx` to display the 4-region pricing catalog, active subscription card, and Paymob checkout launcher (`Linking.openURL(checkoutUrl)`).
   - Add Vitest + RNTL tests proving strikethrough anchor rendering, exact currency formatting via `Intl.NumberFormat` + `tabular-nums`, and checkout payload containing **ZERO** client-supplied prices/amounts.
4. After **Stage B3** passes 100%, proceed to **Stage B4 / Phase 17** (Full OWASP Audit + Multi-Tenant Penetration + k6 Load Tests + Playwright E2E).
