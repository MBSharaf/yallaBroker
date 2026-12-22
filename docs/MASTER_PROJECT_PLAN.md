# الخطة الكاملة للمشروع (Master Project Plan)
# منصة التعاون والتواصل وإدارة الأعمال العقارية (Real Estate B2B SaaS — Web + Mobile)

> **تاريخ الإنشاء / آخر تحديث:** 2026-12-22  
> **الحالة الحالية:** المراحل **Phase 0 حتى Phase 16 (17 / 19 مرحلة — 89.5%)** مكتملة ومختبرة على Backend + SQL Server 2022 Docker + Web + Mobile | المرحلة القادمة: **Phase 17 (الاختبارات الشاملة، التأمين OWASP، واختبارات الحمل k6)**.  
> **نطاق التسليم:** Backend (`.NET 10 LTS` + `SQL Server`) + Web App (`React 19 + Base UI`) + **Mobile App (`React Native + Expo` — Shared Monorepo لـ iOS & Android)** + وثائق هندسية وتشغيلية كاملة (25+ مخرجاً).  
> **ملاحظة حول نظام الربح والاشتراكات:** تم تأجيل تحديد وبناء نظام الربح والاشتراكات والباقات إلى **الخطوة الأخيرة (Final Commercial Step)** لحين انتهاء صاحب المشروع وفريقه من دراسة ملفات النظام وتحديد النموذج المالي النهائي.

---

## سجل القرارات المعتمدة رسمياً (Locked Architecture & Product Decisions)

| # | المجال | القرار المعتمد نهائياً |
| :-: | :--- | :--- |
| 1 | **قاعدة البيانات والعزل** | **Microsoft SQL Server (2022 / 2025 / Azure SQL)** + EF Core 10 + Dual-Layer Isolation (`EF Filters` + `SQL Server RLS` عبر `SESSION_CONTEXT`) + `ROWVERSION` لمنع الحجز المزدوج. |
| 2 | **بيئة التطوير والاختبار** | **Docker Desktop** محلياً (`SQL Server` + `Redis` + `MinIO`) + **`Testcontainers.MsSql`** للاختبارات الحقيقية. |
| 3 | **تطبيق الموبايل والـMonorepo** | **React Native + Expo (SDK 55+) + TypeScript + NativeWind v4** ضمن **Shared Monorepo** مع الويب (`apps/web`, `apps/mobile`, `packages/shared-*`)؛ يُكتب الكود ويُختبر في **كل مرحلة**. |
| 4 | **الهوية البصرية ومحرك المكونات** | **Deep Emerald (`#0F5132`) + Dark Slate (`#0F172A`)** مع Light & Dark Mode + العربية RTL والإنجليزية LTR + **`shadcn/ui` على محرك `Base UI`**. |
| 5 | **التوثيق والامتثال (GOEIC)** | محرك مستندات تحقق ديناميكي يتضمن **شهادة القيد في سجل الوسطاء العقاريين (GOEIC)** كخيار جاهز (إلزامي أو اختياري أو مخفي حسب إعدادات إدارة المنصة). |
| 6 | **إيصال الـCIL وحدود البروكر** | إصدار **ختم زمني ورقم مرجعي غير قابل للتلاعب** عند تسجيل كل Lead (دون المساس بسيادة المطور على القرار)، وحصر تعديل بيانات العميل من البروكر في حالتي `Pending` أو `Update Requested` (مع إتاحة الملاحظات والمرفقات دائماً). |
| 7 | **ترتيب المراحل** | اعتماد الترتيب المعدّل (تضمين Verification Queue في Phase 6، تقديم Marketplace وFollow/Notifications في Phase 9–10 قبل Brokerage Workspace في Phase 11، وربط Pipeline بالـLeads/Deals في Phase 13) لضمان **صفر Mock Data**. |
| 8 | **الربح والاشتراكات (Monetization)** | **مرحلة أخيرة مؤجلة (`Final Commercial Step`):** يُبنى المنتج التشغيلي كاملاً أولاً (مع ترك نقطة توسع نظيفة في المعمارية دون تعقيد)، ثم تُدمج قواعد الباقات والاشتراكات بعد اعتماد صاحب المشروع وفريقه للنموذج التجاري النهائي. |
| 9 | **التحديث الذكي للأسعار (AI Excel/CSV Import)** | رفع شيت Excel/CSV بأي تنسيق أعمدة -> مطابقة ذكية (Parser + AI Parsing Webhook + تنقية Formula Injection) -> **شاشة معاينة وفروق إلزامية (`Preview & Diff Before Commit`)** -> تحديث ذري (`Atomic Transaction` + `ROWVERSION`) + تسجيل كامل في التاريخ والـAudit وإشعار المتابعين. |
| 10 | **مشاركة التحديث على واتساب (WhatsApp Broadcaster)** | توليد رسالة تحديث منسقة (عربي/إنجليزي) بضغطة واحدة (Copy للويب / Native Share Sheet للموبايل) مع **Deep Link** مباشر للمشروع أو المساعد الذكي؛ وللبروكر غير المسجل صفحة تعريفية عامة آمنة (بدون تسريب بيانات خاصة أو VIP) تحوّله فوراً لتسجيل شركته. |
| 11 | **خصوصية المخزون ونظام الـVIP المزدوج (`Dual VIP Model`)** | 4 مستويات ظهور للمطور على المشروع/الوحدة: (1) `Public`، (2) `Summary Only` (إخفاء العدد الدقيق)، (3) **`My VIP Partners Only`** (قائمة شركاء المطور الخاصين `DeveloperPrivateVipPartners`)، و(4) **`Platform VIP Early Access`** (تفعيل اختياري من المطور لمدة 24/48 ساعة عبر `EarlyAccessEndsAt` لباقة VIP المنصة مع شارة `Verified VIP Badge` وحقل `IsPlatformVip` وتحويل تلقائي إلى `Public` عبر `Hangfire` + حماية صارمة في `SQL Server RLS` وواجهات الـAI). |
| 12 | **إعلانات المطورين المدفوعة (`Sponsored / Launch Boost`)** | إدارة حملات إطلاق المطورين من لوحة `Platform Admin` (`Phase 16`) بـ3 قنوات ظهور على Web & Mobile: (1) تثبيت المشروع في أول الـMarketplace (`Featured / Sponsored Slot` بشارة `مميز / إطلاق جديد`)، (2) تثبيت المنشور في المجتمع (`Pinned Sponsored Post` في `Phase 9`)، و(3) إرسال إشعار **`SponsoredLaunchBoost`** عبر **إعادة استخدام محرك إشعارات `Phase 10` القائم بدون بناء نظام جديد** + حد أقصى صارم **`Anti-Spam` (إشعار ترويجي واحد يومياً على مستوى المنصة قابل للتعديل)** + انتهاء تلقائي بـ`Hangfire` + تتبع `Impressions / Clicks` + تسجيل إلزامي في `Admin Audit Logs`. |

---

## 1. ملخص المشروع وقواعد العمل الثابتة (Project Charter & Core Rules)

### 1.1 الرؤية التجارية
بناء منصة **B2B SaaS** احترافية تجمع شركات التطوير العقاري (**Developers**) مع شركات التسويق العقاري (**Brokerages**) والـ**Brokers** والـ**Sales Agents** والموظفين في بيئة رقمية واحدة آمنة (ويب + تطبيق موبايل أصيل) تحل فوضى مجموعات WhatsApp، وتوفر لكل شركة تطوير **AI Agent مستقل** مع تدخل بشري فوري، وسجلات حية للوحدات والأسعار والـLeads (CIL) والصفقات والعمولات.

### 1.2 القواعد الخمس غير القابلة للتفاوض (Core Business Rules)
1. **التسجيل للشركات المعتمدة فقط:** لا يوجد تسجيل مستقل للـFreelancers أو الأفراد. الشركة تتقدم بطلب + مستندات التحقق (السجل التجاري، البطاقة الضريبية، وشهادة GOEIC القابلة للتخصيص)، وتُفعّل بعد موافقة إدارة المنصة، ثم تدعو موظفيها.
2. **الحياد التجاري الكامل:** المنصة لا تحدد مالك الـLead، لا تحدد أو تستقطع أي عمولة، لا توافق على صفقة نيابة عن المطور، لا تسعّر الوحدات، ولا تفرض شركة تسويق على مطور.
3. **سيادة المطور على بياناته:** المطور وحده يدير مشروعاته ووحداته وأسعاره وعروضه وأنظمة سداده ومستوى ظهور مخزونه (`Public` / `Summary Only` / `My VIP Partners Only` / تفعيل اختياري لـ`Platform VIP Early Access`) وعمولاته والـLeads والـDeals وموظفيه ومحادثاته.
4. **حرية الاستكشاف لشركات التسويق المعتمدة:** أي شركة تسويق معتمدة تشاهد جميع المطورين والمشروعات والوحدات المنشورة المتاحة لها (`Public` و`Summary Only`، بالإضافة إلى وحدات `My VIP Partners Only` التي اختارها المطور لها، ووحدات `Platform VIP Early Access` إذا كانت الشركة تحمل `IsPlatformVip = true` أو بعد انتهاء `EarlyAccessEndsAt`) دون موافقة مسبقة لمجرد المشاهدة، وتتابع من تشاء، وتتواصل مع AI Agent كل مطور، وتسجل الـLeads والـDeals.
5. **عزل تام لبيانات الشركات (Strict Multi-Tenancy):** لا يجوز اختلاط أي بيانات أو ملفات أو محادثات أو AI Agents بين شركة وأخرى.

---

## 2. الحزمة التقنية المعتمدة والمعمارية (Confirmed Technical Stack)

| الطبقة | التقنية المعتمدة | السبب والدور الأساسي |
| :--- | :--- | :--- |
| **Backend API** | **ASP.NET Core Web API (`.NET 10 LTS`, C# 14)** — Modular Monolith | أداء عالٍ، دعم طويل الأمد حتى نوفمبر 2028، معاملات ذرية ACID، وAPI واحد موحد يخدم الويب والموبايل. |
| **Database** | **Microsoft SQL Server (2022 / 2025 / Azure SQL)** + **EF Core 10** (`Microsoft.EntityFrameworkCore.SqlServer`) | معتمد لتوافق خبرة الفريق؛ يدعم **Row-Level Security (`SESSION_CONTEXT`)**، **`ROWVERSION`** لمنع الحجز المزدوج، `JSON`، وFull-Text Search (يدعم العربية). |
| **Multi-Tenant Isolation** | **Shared Schema + Dual-Layer Isolation:** EF Core Global Query Filters + **SQL Server RLS (`SECURITY POLICY` + `SCHEMABINDING`)** عبر `DbConnectionInterceptor` | حماية مزدوجة تمنع تسرب أي صف بين الشركات حتى مع Raw SQL أو التقارير، مع Composite Indexes تبدأ بـ`TenantId`. |
| **Auth (Dual Mode)** | ASP.NET Core Identity + **Web (`HttpOnly Secure Cookies` + CSRF)** + **Mobile (`Short-lived JWT` + `Refresh Token Rotation` في Keychain/Keystore)** + TOTP MFA | أمان كامل للويب ضد XSS وأمان قياسي لتطبيقات iOS/Android مع إبطال فوري للجلسات عند حذف موظف. |
| **Realtime & Push** | **ASP.NET Core SignalR** + **Redis Backplane** (Phase 10+) + **FCM / APNs (Expo Notifications)** | محادثات فورية + Typing + Human Takeover + إشعارات فورية للويب وإشعارات Push أصلية على الموبايل. |
| **Background Jobs & Webhooks** | **Transactional Outbox + `Hangfire.SqlServer`** + HMAC-SHA256 + Idempotency + Exponential Backoff + DLQ | موثوقية عالية للـAI Webhooks والإشعارات بدون تكلفة Broker منفصل في البداية. |
| **Storage & CDN** | **S3-Compatible Object Storage (Cloudflare R2 / AWS S3 / Azure Blob)** + **MinIO** محلياً في Docker | عزل ملفات الشركات بـPresigned Short-Lived URLs بدون روابط مباشرة عامة للمستندات الخاصة. |
| **Shared Client Core (Monorepo)** | `clients/packages/*`: **TypeScript + Zod + OpenAPI Client + TanStack Query v5 + Zustand + i18next (RTL/LTR)** | **كتابة منطق الـAPI والتحقق والترجمة والصلاحيات مرة واحدة ومشاركتها بنسبة 50%–70% بين الويب والموبايل!** |
| **Web Frontend** | `clients/apps/web`: **React 19 + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui (`Base UI`) + Origin UI + `GSAP 3 (@gsap/react)` + Motion for React + TanStack Table v8 + Recharts** | لوحات تحكم Enterprise فخمة بطبقات `Glassmorphism` و`3D Tilt` وSidebar مصنّف بفئات، بهوية **Deep Emerald + Dark Slate**، ثنائية اللغة (عربي RTL / إنجليزي LTR) مع Light & Dark Mode. |
| **Mobile App (iOS & Android)** | `clients/apps/mobile`: **React Native + Expo (SDK 55+) + Expo Router + TypeScript + NativeWind v4 + `expo-secure-store` + `expo-notifications` + `expo-av` (Voice) + Share Sheet** | تطبيق أصيل يعمل على Android وiOS يُبنى ويُختبر في **كل مرحلة** بالتوازي مع الويب، مصمم لسرعة العمل الميداني. |
| **Local Dev & Containers** | **Docker Desktop + Docker Compose** (`SQL Server` + `Redis` + `MinIO`) | بيئة تطوير واختبار متطابقة مع الإنتاج بدون مشاكل تثبيت يدوية. |
| **QA & Automation** | **Backend:** xUnit + WebApplicationFactory + **`Testcontainers.MsSql`**<br>**Web:** Vitest + RTL + Playwright + axe-core<br>**Mobile:** **Jest + React Native Testing Library (RNTL) + TypeScript/Expo Bundle Check + Maestro E2E (`.maestro/*.yaml`)**<br>**Performance:** k6 | تغطية اختبارية شاملة وحقيقية على السيرفر والويب والموبايل قبل إغلاق أي مرحلة. |

---

## 3. هيكل الـShared Monorepo وتنظيم ملفات وإجراءات تطبيق الموبايل (Mobile & Monorepo Blueprint)

تطبيقاً لقرار صاحب المشروع بأن يكون **تطبيق الموبايل مدمجاً بوضوح في الخطة (تنظيم الملفات، الإجراءات اليومية، الكود المشترك، والاختبار في كل مرحلة)**، هذا هو المرجع الإلزامي لبنية الـMonorepo وإجراءات العمل من Phase 5 حتى Phase 18:

### 3.1 الهيكل الدقيق للملفات والمجلدات (Root + Backend + Shared Monorepo)

```text
d:\real state\
├── docs/                                         # كافة وثائق التحليل والهندسة والاختبار والأدلة (25+ ملفاً)
├── infra/
│   ├── docker/
│   │   ├── docker-compose.yml                    # SQL Server 2022/2025 + Redis + MinIO (S3 محلي)
│   │   └── sql-init/                             # سكربتات تفعيل Full-Text وRLS الأولية
│   ├── ci/                                       # GitHub Actions (Backend + Web + Mobile + Shared Tests)
│   └── scripts/                                  # سكربتات توليد عقود OpenAPI إلى shared-types
├── backend/                                      # ASP.NET Core (.NET 10 LTS) + EF Core 10 + SQL Server
│   ├── src/
│   │   ├── Platform.Api/                         # Controllers v1, Dual Auth, Tenant Middleware, SignalR Hubs
│   │   ├── Platform.Shared/                      # Result Pattern, Multi-Tenant Abstractions, Audit Contracts
│   │   ├── Platform.Infrastructure/              # SQL Server DbContext, RLS Interceptor, Hangfire, R2/S3, Redis, FCM/APNs
│   │   └── Modules/                              # Identity, Teams, Catalog, Marketplace, Crm, Commissions, Chat, Knowledge, Notifications, PlatformAdmin
│   └── tests/
│       ├── Platform.UnitTests/                   # xUnit Domain & Business Rules
│       ├── Platform.IntegrationTests/            # WebApplicationFactory + Testcontainers.MsSql
│       └── Platform.SecurityTests/               # SQL Server RLS + IDOR + Dual Auth + Webhook Security
└── clients/                                      # Frontend Shared Monorepo (npm/Turborepo Workspaces)
    ├── package.json                              # Root Workspaces + React 19 pinned resolutions + unified scripts
    ├── turbo.json                                # تنسيق البناء والاختبار (build, lint, typecheck, test)
    ├── packages/                                 # المنطق المشترك (50%–70% من كود الواجهة يُكتب مرة واحدة!)
    │   ├── shared-types/                         # أنواع TypeScript مولّدة آلياً من OpenAPI v1 (DTOs, Enums, Errors)
    │   ├── shared-schemas/                       # مخططات التحقق Zod (تسجيل شركة، وحدة، Lead، Deal، عمولة، شات)
    │   ├── shared-api/                           # HTTP Client (يدعم Cookie للويب وBearer/Refresh للموبايل) + SignalR + TanStack Query Hooks
    │   ├── shared-i18n/                          # ملفات الترجمة ar.json (RTL) و en.json (LTR) + قواعد الاتجاه
    │   ├── shared-tokens/                        # Design Tokens الموحدة (Deep Emerald, Dark Slate, Dark Mode, Spacing)
    │   └── shared-utils/                         # دوال الصلاحيات (hasPermission), تنسيق العملات EGP/USD, التواريخ, التحقق
    └── apps/
        ├── web/                                  # تطبيق الويب (React 19 + Vite + Tailwind v4 + shadcn/Base UI)
        │   ├── src/
        │   │   ├── app/                          # Providers, Router, Tenant-scoped QueryClient
        │   │   ├── design-system/                # مكونات Base UI + shadcn + Motion Primitives
        │   │   ├── layouts/                      # DeveloperLayout, BrokerageLayout, AdminLayout, AuthLayout
        │   │   ├── features/                     # auth, team, developer, brokerage, marketplace, chat, crm, commissions, knowledge, admin
        │   │   └── tests/                        # Vitest + React Testing Library
        │   └── e2e/                              # Playwright E2E + axe-core WCAG + RTL/LTR tests
        └── mobile/                               # تطبيق الموبايل الأصيل (React Native + Expo SDK 55+ + NativeWind v4)
            ├── app.config.ts                     # إعدادات Android/iOS، الأذونات (كاميرا، مايك، إشعارات)، Deep Links
            ├── eas.json                          # ملفات بناء Expo EAS (development, preview, production)
            ├── metro.config.js                   # ربط NativeWind + Shared Monorepo Packages
            ├── global.css                        # ألوان الـDesign System الموحدة لـNativeWind
            ├── src/
            │   ├── app/                          # Expo Router (التنقل بالملفات: (auth), (developer), (brokerage), (admin), chat/[id], unit/[id])
            │   ├── components/                   # مكونات Mobile-Native (BottomSheet, SwipeCard, VoiceRecorder, OfflineBanner, Skeleton)
            │   ├── features/                     # شاشات الموبايل لكل موديول (Auth, Team, Catalog, Marketplace, Follow, BrokerHome, Chat, CRM, Commissions, Knowledge, AdminLite)
            │   ├── services/                     # expo-secure-store (Keychain/Keystore), Biometrics, Push Notifications (FCM/APNs), Share-to-WhatsApp, SignalR Mobile Lifecycle
            │   └── theme/                        # RTL Manager (I18nManager), Light/Dark Theme Provider
            ├── __tests__/                        # Jest + React Native Testing Library (لكل شاشة ومكون في كل مرحلة)
            └── .maestro/                         # سيناريوهات اختبار E2E للموبايل (00-smoke.yaml إلى 10-platform-admin.yaml)
```

### 3.2 إجراءات العمل القياسية لتطبيق الموبايل في كل مرحلة (Mobile Standard Operating Procedures — SOP)

في **كل مرحلة برمجية (من Phase 5 حتى Phase 16)**، يتم الالتزام حرفياً بخطوات التسلسل التالية قبل إغلاق المرحلة:

1. **خطوة العقود المشتركة أولاً (`Contract-First Sync`):**
   * بعد بناء API المرحلة في `.NET 10` وتحديث OpenAPI، يتم توليد الأنواع في `packages/shared-types` وتحديث `packages/shared-schemas` و`packages/shared-api` و`packages/shared-i18n` أولاً.
   * **ممنوع** تكرار استدعاءات API أو قواعد التحقق أو نصوص الترجمة يدوياً داخل `apps/mobile` أو `apps/web`.
2. **خطوة بناء واجهة الموبايل بتجربة أصلية (`Mobile-Native UX`):**
   * كل ميزة تُبنى في `apps/web` تُبنى لها شاشة مخصصة للموبايل في `apps/mobile/src/features/<module>/` تستخدم مكونات الهاتف المناسبة (`Bottom Tabs`، `Filter Bottom Sheet`، `Pull-to-Refresh`، `Infinite Scroll`، `Voice Recorder`، `Camera/Document Picker`، و`Native Share`).
   * تغطية جميع الحالات الإلزامية على الموبايل: `Loading Skeleton`، `Empty State`، `Error State`، **`Offline / No Internet Banner`**، `Permission Denied`، و`RTL/LTR` مع `Light/Dark Mode`.
3. **خطوة الأمان الخاصة بالموبايل (`Mobile Security SOP`):**
   * حفظ الـAccess/Refresh Tokens حصراً في **`expo-secure-store`** (iOS Keychain / Android Keystore) — وممنوع تماماً `AsyncStorage` لأي بيانات حساسة.
   * مسح **TanStack Query Cache** وذاكرة الموبايل فوراً عند تسجيل الخروج أو استلام `401 / Session Revoked` لمنع بقاء بيانات شركة/موظف سابق على الجهاز.
   * تسجيل `DeviceId` و`PushToken` مع الجلسة في Backend ليتم إلغاؤهما فوراً عند حذف أو تعطيل الموظف.
4. **خطوة بوابة الاختبار الإلزامية للموبايل في كل مرحلة (`Mobile Quality Gate`):**
   * **الفحص 1 (الأنواع والبناء):** `tsc --noEmit` + `expo export --platform android` (التأكد من خلو الكود من أي خطأ TypeScript أو Metro Bundling).
   * **الفحص 2 (اختبارات الوحدات والشاشات):** تشغيل **`Jest + React Native Testing Library`** على كل شاشات المرحلة (التحقق من النماذج، الصلاحيات، حالات الخطأ/الفراغ، وRTL).
   * **الفحص 3 (اختبار التكامل والـAPI المشترك):** اختبار `packages/shared-api` و`shared-schemas` ضد عقود Backend الحقيقية.
   * **الفحص 4 (اختبارات E2E للموبايل بـMaestro):** كتابة ملف `.maestro/<phase>.yaml` للمرحلة وتشغيله فعلياً عند توفر Android Emulator (أو توثيق حالته بشفافية تامة كـ`Blocked` إذا لم يكن الـEmulator مثبتاً بعد، دون تسجيله `Passed` أبداً إلا بعد التشغيل الفعلي).
5. **بناء ونشر نسخ التجربة والإنتاج (`Expo EAS Pipeline`):**
   * تشغيل محلي سريع أثناء التطوير عبر **Expo Development Client** على Android Emulator أو هاتف فعلي (Android / iPhone).
   * بناء نسخ Android (`.apk` / `.aab`) وiOS (`.ipa`) سحابياً عبر **Expo EAS Build** ورفعها لمتجري **Google Play** و**Apple App Store** في Phase 18.

---

### 3.3 القاعدة الذهبية لتوازي الكود والاختبار (Web + Mobile Parity Rule)

تطبيقاً لقرار صاحب المشروع: **أي ميزة أو مرحلة برمجية تبدأ من Phase 5 لا تُعدّ مكتملة إلا بتحقيق الأربعة أركان معاً:**
1. **Backend API & SQL Server (`backend/`):** Endpoints + Business Logic + SQL Server RLS + Migrations + Unit/Integration/Security Tests (`xUnit` + `Testcontainers.MsSql`).
2. **Shared Packages (`clients/packages/`):** تحديث العقود (`shared-types`)، والتحقق (`shared-schemas`)، وHooks (`shared-api`)، والترجمة العربية/الإنجليزية (`shared-i18n`).
3. **Web Application (`clients/apps/web/`):** بناء الشاشات بكل حالاتها (Loading, Empty, Error, Permission Denied, RTL/LTR, Responsive) + اختبارها (`Vitest` + `Playwright`).
4. **Mobile Application (`clients/apps/mobile/`):** بناء شاشات وتدفقات الموبايل المخصصة للمرحلة + اختبارها (`Jest` + `RNTL` + فحص TypeScript/Metro Bundle + `Maestro` E2E Flows).

> **توضيح شفاف حول اختبار الموبايل على Windows:**
> * اختبارات **Jest + RNTL + TypeScript + Expo Export Bundle** تعمل تلقائياً 100% محلياً على Windows في كل مرحلة.
> * اختبارات **Maestro E2E على Android** تعمل محلياً فور توفر Android Emulator (عبر Android Studio)، بينما تُبنى وتُختبر نسخ **iOS** عبر **Expo EAS Build** السحابي أو جهاز iPhone فعلي بـExpo Dev Client. أي اختبار لا تتوفر بيئته يُسجّل بصدق كـ `Blocked` مع السبب ولا يُسجّل `Passed` أبداً.

---

## 4. خارطة الاعتماديات بين المراحل (Phases 0–18)

```mermaid
flowchart TD
    P0["Phase 0-1: Audit, Skills, Market & Evaluation ✅"] --> P2["Phase 2: BA, PRD & Mobile/Web Requirements"]
    P2 --> P3["Phase 3: System Architecture, SQL Server ERD & API/AI Contracts"]
    P3 --> P4["Phase 4: Web & Mobile Design System + Interactive Prototype"]
    P4 --> P5["Phase 5: Foundation (NET 10, SQL Server Docker, Web + Mobile Monorepo, CI)"]
    P5 --> P6["Phase 6: Dual Auth, SQL RLS Isolation & Company Verification (Web + Mobile)"]
    P6 --> P7["Phase 7: Team Management & Permission Builder (Web + Mobile)"]
    P7 --> P8["Phase 8: Developer Workspace — Projects, Units, Offers, Posts (Web + Mobile)"]
    P8 --> P9["Phase 9: Marketplace, Communities, Feed, Search & Saved (Web + Mobile)"]
    P9 --> P10["Phase 10: Follow System, SignalR & Mobile Push Notifications (Web + Mobile)"]
    P10 --> P11["Phase 11: Brokerage Workspace & Personal Broker App (Web + Mobile)"]
    P11 --> P12["Phase 12: 3-Pane/Mobile Chat, Voice Notes, AI Webhooks & Human Takeover"]
    P12 --> P13["Phase 13: Leads (CIL), Deals & My Business Pipeline (Web + Mobile)"]
    P13 --> P14["Phase 14: Commission Management Engine (Web + Mobile)"]
    P14 --> P15["Phase 15: Knowledge Center (AI Sources) & Reports (Web + Mobile)"]
    P15 --> P16["Phase 16: Full Platform Administration Control Center (Web + Admin Mobile Lite)"]
    P16 --> P17["Phase 17: Full E2E (Scenarios 1-11), Security, SQL RLS & Load Testing (Web + Mobile)"]
    P17 --> P18["Phase 18: Cloud Deploy, App Store/Play Store Pipeline & 25 Final Docs"]
    P18 --> P19["Final Commercial Step (مؤجل): Monetization & Subscriptions\n(يُحدد لاحقاً من صاحب المشروع وفريقه)"]
```

---

## 5. الخطة التفصيلية لكل مرحلة (Phases 0–18: Backend + Web + Mobile + Testing)

### PHASE 0 — Project Audit, Skills & Stack Selection *(الحالة: مكتملة — بانتظار الاعتماد)*
* **الهدف:** فحص بيئة التطوير، حصر الـSkills، تحليل مراجع التصميم الـ6، مقارنة 14+ مكتبة واجهات، وتثبيت حزمة Backend + SQL Server + Web + Mobile.
* **المخرجات:** تقرير `01_skills_tech_and_ui_research_report.md` (محدّث لـSQL Server + Docker + Mobile) + هذا الملف (`MASTER_PROJECT_PLAN.md`).
* **درجة التعقيد:** Medium.

### PHASE 1 — Business Research & Impartial Evaluation *(الحالة: مكتملة — بانتظار الاعتماد)*
* **الهدف:** دراسة السوق العقاري المصري والعالمي، التشريعات (GOEIC / قانون 21/2022 / Egypt MLS)، المنافسين، النماذج التجارية، والتقييم المحايد `/10` + إعداد الشرح المبسط الكامل للنظام.
* **المخرجات:** تقرير `02_business_research_and_evaluation.md` + `docs/SYSTEM_OVERVIEW_SIMPLE_GUIDE.md` + قائمة القرارات `04_executive_decisions_and_approval_checklist.md`.
* **درجة التعقيد:** Medium.

---

### PHASE 2 — Requirements Engineering (BA, PRD, Permissions & Mobile Scope)
* **الهدف:** صياغة جميع المتطلبات الوظيفية وغير الوظيفية وقصص المستخدم ومعايير القبول لكل من **الويب وتطبيق الموبايل**.
* **النطاق والمهام:**
  * إعداد Business Analysis الشامل وتوثيق القواعد الخمس والقيود وتكامل المميزات الاستراتيجية الـ3 مع قواعد العمل.
  * كتابة **PRD كامل** لكل الموديولات بـUser Stories بصيغة Given/When/Then تشمل رحلة الويب ورحلة الموبايل، بما في ذلك:
    * تدفق **Smart AI Price Sheet Import** (الرفع، المطابقة، `Preview & Diff`، حالات تعارض الأسعار/الحجز، التأكيد الذري، والتراجع/Rollback).
    * تدفق **WhatsApp Update Broadcaster** (توليد الرسالة، النسخ/المشاركة، مسار البروكر المسجل مقابل مسار البروكر غير المسجل عبر صفحة التوجيه العامة الآمنة).
    * تدفق **Flexible Inventory Visibility Controls — Dual VIP Model**: (`Public` / `Summary Only` / **`My VIP Partners Only`** لإدارة قائمة شركاء المطور الخاصين / **`Platform VIP Early Access`** الاختياري لمدة 24 أو 48 ساعة مع التحول التلقائي لـ`Public` وشارة **`Verified VIP Badge`**، وقواعد الـAI Agent والإشعارات مع كل مستوى).
    * تدفق **Sponsored / Launch Boost Campaigns (`Platform Admin`)**: جدولة وتشغيل وإيقاف الحملات الإعلانية للمشروعات/العروض المنشورة، قنوات الظهور الـ3 (`Featured Slot`، `Pinned Sponsored Post`، وإشعار `SponsoredLaunchBoost` عبر محرك `Phase 10`)، قيد **`Anti-Spam Daily Limit`** (إشعار واحد يومياً على مستوى المنصة)، وتتبع `Impressions / Clicks`.
  * بناء مصفوفة الصلاحيات الكاملة (`View/Create/Edit/Delete/Approve/Reject/Export/Manage` + صلاحية `Import Price Sheet` و`Manage Visibility Grants`) لجميع الأدوار.
  * بناء **Requirements Traceability Matrix (RTM)** لربط كل متطلب بالاختبار المقابل على Backend وWeb وMobile.
* **المخرجات:** `docs/03-business-analysis.md`، `docs/04-prd.md`، `docs/05-permissions-matrix.md`، `docs/06-rtm.md`.
* **الاختبار والـDoD:** تدقيق RTM 100% وموافقة صاحب المشروع قبل Phase 3.
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

---

### PHASE 3 — System Architecture, SQL Server ERD & API/AI Contracts
* **الهدف:** التصميم الهندسي الكامل للنظام، وقاعدة بيانات SQL Server، وعزل Multi-Tenancy، وعقود الـAPI للويب والموبايل، وعقود AI Webhooks.
* **النطاق والمهام:**
  * تصميم High-Level & Low-Level Architecture (Modular Monolith + Web/Mobile Monorepo).
  * تصميم **ERD الكامل على SQL Server** (50+ كياناً: PKs `UNIQUEIDENTIFIER`/`BIGINT`, FKs, Constraints, Composite Indexes تبدأ بـ`TenantId`, `ROWVERSION`, Soft Delete, Retention Policy, `SECURITY POLICY` RLS)، شاملاً:
    * جداول مرحلية لاستيراد الأسعار: **`PriceSheetImportBatches`** و**`PriceSheetImportRows`** (مع تخزين لقطة `OldValue / NewValue / ActionType / ConflictStatus` قبل التأكيد).
    * جداول خصوصية المخزون ونظام **Dual VIP Model**:
      * حقل **`IsPlatformVip`** (`BIT NOT NULL DEFAULT 0`) على جدول `Companies` (محمي من التعديل الذاتي، يُربط لاحقاً بباقة VIP في `Final Commercial Step` وتظهر به شارة `Verified VIP Badge`) وتمريره بأمان داخل `SESSION_CONTEXT(N'IsPlatformVip')`.
      * حقل **`VisibilityMode`** (`Public=1`, `SummaryOnly=2`, `MyVipPartnersOnly=3`, `PlatformVipEarlyAccess=4`) + **`EarlyAccessEndsAt`** (`DATETIME2(3) NULL` بتوقيت UTC) على `Projects` و`Units`.
      * جدول **`DeveloperPrivateVipPartners`** (`DeveloperTenantId`, `BrokerageTenantId`, `AddedByUserId`, `CreatedAt`) لقائمة شركاء المطور الخاصين + جدول **`InventoryVisibilityGrants`** للاستثناءات المخصصة لكل مشروع/وحدة.
      * سياسة **`SQL Server RLS FILTER PREDICATE`**: تسمح برؤية صف `MyVipPartnersOnly` فقط للشركات المدرجة لدى المطور، وتسمح برؤية صف `PlatformVipEarlyAccess` فقط إذا كان `SESSION_CONTEXT('IsPlatformVip') = 1` **أو** انتهت المدة فعلياً (`EarlyAccessEndsAt <= SYSUTCDATETIME()` لمنع أي فجوة زمنية حتى لو تأخر Job ثوانٍ!)، مع **`Hangfire.SqlServer` Scheduled Job** لتحويل الحالة رسمياً إلى `Public` وإطلاق إشعارات العامة وتسجيل الـAudit Log.
    * طبقة تجميع خاصة لـ**`Summary Only`** تمنع تسرب العدد الدقيق للوحدات المتاحة حتى عبر `totalCount` أو الفلاتر في الـAPI.
    * جداول حملات **`Sponsored / Launch Boost`**: جدول `SponsoredCampaigns` (`CampaignId`, `DeveloperTenantId`, `TargetType`, `TargetId`, `PinnedPostId`, `TargetCommunityIds`, `BadgeLabel`, `StartsAt`, `EndsAt`, `Status`, `SendPushNotification`, `CreatedByAdminId`) + جدول إحصائيات يومي خفيف `SponsoredCampaignDailyStats` (`CampaignId`, `StatDate`, `Impressions`, `Clicks` لمنع ضغط القفل على الصفوف عند التصفح الكثيف) + `LaunchBoostDispatchLog` + إعداد `PlatformSettings.DailySponsoredPushLimit` (افتراضي = `1` يومياً على مستوى المنصة) + التحقق الذري لمنع تجاوز الحد اليومي ومنع الترويج لمشروعات `Draft` أو `VIP`.
  * تصميم تدفق **Dual Auth** (Web Cookies vs Mobile JWT/Refresh + Device Sessions) وتدفق **Push Notifications (FCM/APNs)** وبنية **Deep Links / Universal Links** وصفحة الهبوط الترويجية العامة الآمنة (`Public Teaser Endpoint` بدون أي بيانات خاصة أو VIP).
  * تصميم OpenAPI v1 Specification الكاملة، و**AI Automation Webhook Contracts** شاملةً: (1) عقود الشات والـTakeover، (2) **عقد AI Excel/CSV Column Mapping & Parsing** (`HMAC-SHA256`، تنقية Formula Injection، عزل Tenant)، و(3) **عقود AI Knowledge & Live Inventory Scoping** المرتبطة بـ`BrokerageTenantId` الموثّق من المحادثة لمنع تسريب وحدات `VIP` أو أعداد `Summary Only`.
  * فصل تصميم Activity Logs (التشغيلي) عن Audit Logs (التدقيقي المحمي).
* **المخرجات:** `docs/07-system-architecture.md`، `docs/08-sql-server-erd-and-schema.md`، `docs/09-api-documentation.md`، `docs/10-ai-webhook-contracts.md`، `docs/11-security-and-multitenancy.md`.
* **الاختبار والـDoD:** مراجعة أمنية ضد OWASP ASVS / API Top 10 / MASVS (للموبايل) وتدقيق سياسات RLS لـ`VIP` و`Summary Only` واعتماد صاحب المشروع.
* **درجة التعقيد:** Very High.

---

### PHASE 4 — UI/UX Design *(تصميم صاحب المشروع — مُنفَّذ ككود ✅)*
* **المصدر:** الـ11 شاشة + ملف SVG + مواصفات الـMaster UI Prompt التي سلّمها صاحب المشروع. لم يُضَف أي تصميم من خارجها؛ الشاشات التي لا يوجد لها رسم (مثل الجلسات وقوائم الفريق) بُنيت بنفس المكونات والألوان.
* **المنفَّذ:** مكتبة المكونات `clients/packages/ui`، وشاشات المطور والتسويق والأدمن على الويب (`/design/*`)، وتبويبات الوسيط الثلاثة على الموبايل (`/preview`).
* **حدود مهمة:** شاشات `/design` و`/preview` **معاينة ببيانات تجريبية** ومستبعدة من نسخ الإنتاج، وتُربط بالـAPI عند تنفيذ مراحلها (`8–16`). صور المشروعات رسوم مؤقتة لحين توفر صور حقيقية.

---

### PHASE 5 — Project Foundation, Docker SQL Server & Web/Mobile Monorepo *(Backend + Web + Mobile مكتملة ✅ | تشغيل Docker مؤجل)*
* **الهدف:** إنشاء البنية البرمجية الكاملة القابلة للتشغيل والاختبار (أول مرحلة كود!).
* **المهام المنفذة (الجزء أ — Backend & Infrastructure ✅):**
  * **Infra & Docker:** تهيئة Git، إنشاء `infra/docker/docker-compose.yml` (`SQL Server 2022`, `Redis 7`, `MinIO`)، إعداد `.env.example` (صفر Secrets في Git)، وبناء GitHub Actions CI في `.github/workflows/backend-ci.yml`.
  * **Backend:** تهيئة `.NET 10 LTS` Modular Monolith (`Platform.Shared`, `Platform.Infrastructure`, `Platform.Api` + هيكل الموديولات الـ10) + EF Core 10 (`UseSqlServer`) + `TenantSessionContextInterceptor` + نواة SQL Server RLS (`sec.TenantIsolationPolicy` + `aud.TR_AuditLogs_PreventModification`) + أول Migration (`20261219000001_InitialFoundationAndRls`) + Serilog + RFC 9457 ProblemDetails + Health Checks (`/health/live`, `/health/ready`) + `Hangfire.SqlServer` + نواة Audit Logs وOutbox.
  * **الاختبارات المنفذة:** `20/20 Passed` (`12 Unit` + `3 Integration` + `5 Security & Zero-Drift Migration`) + `5` اختبارات `Testcontainers.MsSql` مبنية بـ0 أخطاء وموسومة `Blocked` محلياً لحين تشغيل Docker Desktop (وتعمل تلقائياً في CI).
* **الجزء ب (الواجهات) ✅:** Monorepo في `clients/`: `packages/core` (API + أنواع + تحقق + نصوص عربي/إنجليزي مشتركة)، `packages/ui`، `apps/web`، `apps/mobile`، وCI في `.github/workflows/clients-ci.yml`.
* **المؤجل:** تشغيل `Docker Compose` و`MinIO` و`Testcontainers` لحين انتهاء تحميل Docker. البديل المحلي الحالي: `LocalDB` + تخزين الملفات على القرص (راجع `DOC-13`).
* **المخرجات المكتملة:** هيكل كود الباكاند والـDocker كامل + `docs/13-environment-setup-guide.md` + `docs/14-database-migration-guide.md` + `docs/15-master-test-plan.md`.
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

---

### PHASE 6 — Dual Authentication, SQL RLS Isolation & Company Verification *(Backend + Web + Mobile مكتملة ✅)*
* **الهدف:** تسجيل الشركات فقط، التحقق الإداري، التفعيل، المصادقة المزدوجة الآمنة، وعزل المستأجرين على SQL Server.
* **المهام المنفذة (Backend & Security ✅):**
  * موديول `Platform.Modules.Identity` (`IdentityDbContext` + Migration `20261219000002_IdentitySchemaAndRls` + سياسة SQL Server RLS `sec.IdentityIsolationPolicy`).
  * تسجيل الشركات فقط (`BR-01`) مع مستندات التحقق القابلة للتخصيص ومنها `GOEIC_REGISTRY_CERT` لمصر، رفع وتنزيل المستندات عبر روابط `HMAC-SHA256` قصيرة العمر ومعزولة بمسار الشركة (`tenants/{companyId}/verification/...`).
  * قائمة مراجعة وتوثيق الشركات (`Verification Queue`: `Under Review / Approve / Reject with mandatory reason / Resubmit / Suspend with instant session termination / Reactivate / Platform VIP Toggle / GOEIC Config`).
  * المصادقة المزدوجة (**Dual Auth**): `HttpOnly Cookies + Double-Submit X-CSRF-TOKEN` للويب، و`JWT 15m + Refresh Token Rotation + Reuse Detection + Device Binding` للموبايل، مع `PBKDF2-SHA512 (210k)`, `TOTP MFA (RFC 6238)`, `Account Lockout (5 attempts / 15m)`, `Email Verification`, `Password Reset`, `Remote Session Revocation`, و`Login Activity`.
  * **الاختبارات الفعلية:** **38/38 Passed (100%)** (`17 Unit` + `12 Integration` + `9 Security & Zero-Drift Migrations`) + `6` اختبارات `Testcontainers.MsSql` مبنية بـ0 أخطاء وموسومة `Blocked` محلياً لحين تشغيل Docker Desktop.
* **الواجهات ✅:** على الويب والموبايل: التسجيل ورفع المستندات، متابعة الطلب، الدخول وMFA، استعادة كلمة المرور، الجلسات، ومراجعة التوثيق. على الويب فقط: تعديل بيانات الشركة عند إعادة التقديم، إعداد متطلبات المستندات، وشارة VIP.
* **إصلاحات المراجعة ✅:** إرسال الإيميلات فعلياً عبر Outbox، رفع الملفات (S3 حقيقي أو قرص محلي مع فحص محتوى الملف)، إنشاء أول أدمن، إعادة إرسال رابط التأكيد، قفل الحساب عند فشل MFA، ومعدلات الطلبات.
* **درجة التعقيد:** Very High.

---

### PHASE 7 — Team Management & Flexible Permission Builder *(Backend + Web + Mobile مكتملة ✅)*
* **الهدف:** إدارة موظفي الشركة وبناء صلاحيات مرنة بالكامل مع منع تصعيد الصلاحيات وحفظ السجل التدقيقي.
* **المهام المنفذة (Backend & Security ✅):**
  * موديول `Platform.Modules.Teams` (`TeamsDbContext` + Migration `20261219000003_TeamsSchemaAndRls` + سياسة SQL Server RLS `sec.TeamsIsolationPolicy` على جميع جداول `tms.*` السبعة).
  * كتالوج الصلاحيات المركزي (`PlatformPermissions` — جميع مفاتيح `DOC-05`)، الـ22 دوراً ابتدائياً القابلة للتخصيص (`9 Developer + 7 Brokerage + 6 Platform`) والإنشاء التلقائي عند تسجيل الشركة (`CompanyWorkspaceProvisioner`).
  * محرك التقييم المرن (`PermissionEvaluator`: `Union(Roles) + Grants - Denies`) ومعالج التفويض الديناميكي (`PermissionPolicyProvider` + `PermissionAuthorizationHandler`) + حاجز الحياد التجاري الصلب (`BR-06`).
  * إدارة الفرق الفرعية (`TeamGroups`)، الدعوات (`Send / Resend / Cancel / Accept` برموز `SHA-256` مؤقتة)، إدارة الموظفين، `Permission Builder` (`Roles CRUD` + `UserPermissionOverrides`)، منع تصعيد الصلاحيات (`BR-04` مع تسجيل `SECURITY_PRIVILEGE_ESCALATION_BLOCKED`)، حماية آخر `Company Owner`، والطرد الفوري لجلسات الويب والموبايل عند التعطيل أو الحذف مع الحفاظ الكامل على `AuditLogs` و`ActivityLogs` (`Scenario 9`).
  * **الاختبارات الفعلية:** **50/50 Passed (100%)** (`20 Unit` + `16 Integration` + `14 Security & Zero-Drift Migrations`) + `7` اختبارات `Testcontainers.MsSql` مبنية بـ0 أخطاء وموسومة `Blocked` محلياً لحين تشغيل Docker Desktop.
* **الواجهات ✅:** على الويب والموبايل: الموظفون، الدعوات، التعطيل، وصلاحيات كل موظف (Accordion على الموبايل). على الويب فقط: إنشاء الأدوار والفرق الفرعية ونطاق البيانات.
* **إصلاحات المراجعة ✅:** سد ثغرات تصعيد الصلاحيات (رفع المنع، توسيع نطاق البيانات، تعديل دور أعلى، إعادة تفعيل المالك) وإرسال إيميل الدعوة.
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

---

### PHASE 8 — Developer Workspace: Profile, Projects, Units, Smart AI Import, Visibility & WhatsApp Broadcaster (Web + Mobile) *(مكتمل 100% ✅ — Backend + Web + Mobile + SQL Server 2022 RLS + S3)*
* **الجزء الأول ✅ (Backend + Web + Mobile):** ملف الشركة، المشاريع، الوحدات، تاريخ الأسعار والحالات، منع الحجز المزدوج (`ROWVERSION`)، استيراد `Excel/CSV` بـ`Preview & Diff` وحفظ ذري (`Atomic Commit/Rollback`) وحماية `Zip-Bomb` و`Formula Injection`، مستويات الظهور الأربعة (`Dual VIP`) بـ`SQL Server RLS`، شركاء `My VIP Partners`، الإطلاق المبكر وانتهاؤه التلقائي عبر `Hangfire` مع تجميع الأحداث (`sp_getapplock`)، رسالة واتساب، وصفحة المشروع العامة `/p/{id}`.
* **الجزء الثاني ✅ (Backend + Web + Mobile):**
  * رفع الصور والبروشورات (`cat.CatalogAssets`) لملف الشركة والمشاريع والوحدات والمنشورات عبر `IObjectStorage` (`RustFS S3 / MinIO / Local`) مع فحص `Magic Bytes`.
  * إدارة المنشورات (`cat.Posts`: Draft / Published / Scheduled مع نشر تلقائي مجدول / Archived).
  * العروض الخاصة (`cat.UnitOffers`: إنشاء، تعديل، إيقاف، وحذف على المشروع أو الوحدة).
  * التعديل الجماعي الذري اليدوي للوحدات (`POST /api/v1/developer/units/bulk-update` بحد 200 وحدة وحماية الوحدات المباعة).
  * تخصيص وحدة/مشروع لشركة تسويق بالاسم (`cat.InventoryVisibilityGrants`) بفرض مباشر داخل `SQL Server RLS` (`CatalogRlsScripts.UpV2`) مع إخفاء الوحدات `Suspended` والكيانات المحذوفة منطقياً.
  * وصلة اختيارية لخدمة مطابقة الأعمدة بالذكاء الاصطناعي (`IColumnMappingAdvisor` / `AI_PARSING_WEBHOOK_URL` بتوقيع `HMAC-SHA256`) فوق القاموس العربي/الإنجليزي السريع.
  * استكمال تكافؤ الموبايل (تعديل مطابقة أعمدة الاستيراد، شاشة ملف الشركة، المنشورات، العروض، وإنهاء الإطلاق المبكر).
* **الهدف:** تمكين المطور من إدارة ملفه العام، مشروعاته، وحداته، تاريخ الأسعار والتوفر، العروض، المنشورات، **التحديث الذكي للأسعار بـAI Excel/CSV**، **مستويات خصوصية المخزون**، و**مشاركة التحديثات على واتساب** على الويب والموبايل.
* **المهام:**
  * **Backend:**
    * Developer Overview KPIs حقيقية، Company Profile، Projects CRUD، Units CRUD، `UnitPriceHistory` و`UnitStatusHistory` التلقائي، **Optimistic Concurrency بـ`ROWVERSION`**، Special Offers، وPosts Management.
    * **Smart AI Price Sheet Import:** رفع ملفات `Excel/CSV` (`ClosedXML`/`CsvHelper`) + فحص وتنقية **CSV/Excel Formula Injection** وحدود الحجم -> إرسال العناوين والعينات المعقّمة لعقد **AI Parsing Webhook** (مع Sandbox Mock للاختبار وذاكرة Mapping لكل مطور) -> حفظ النتائج في `PriceSheetImportBatches/Rows` -> إرجاع **`Preview & Diff`** دقيق (جديد / تغيير سعر قديم->جديد / تغيير حالة / تعارضات `ROWVERSION` / أخطاء صفوف) -> تنفيذ **Atomic SQL Server Transaction + Rollback كامل عند أي فشل** عند ضغط `Confirm` مع تسجيل فوري في `UnitPriceHistory`, `UnitStatusHistory`, `AuditLogs` وجدولة إشعارات المتابعين عبر Outbox.
    * **Flexible Inventory Visibility Controls (`Dual VIP Model`):**
      * إدارة قائمة **`Developer Private VIP Partners`** الخاصة بكل مطور (إضافة/إزالة شركات تسويق يثق بها) + ضبط `VisibilityMode` (`Public`, `SummaryOnly`, `MyVipPartnersOnly`, `PlatformVipEarlyAccess`) على مستوى المشروع أو الوحدة.
      * عند تفعيل **`Platform VIP Early Access`** اختيارياً بمدة (24h / 48h): حساب `EarlyAccessEndsAt` (UTC)، وجدولة **`Hangfire.SqlServer` Delayed Job** يقوم تلقائياً عند انتهاء المدة بتحويل `VisibilityMode` إلى `Public`، وتسجيل التغيير في `AuditLogs` بصفة `System Actor`، وإطلاق إشعارات المتابعين العاديين (دون أي تدخل يدوي من المطور!).
      * تفعيل **`SQL Server RLS Policy`** لفرض عزل `MyVipPartnersOnly` و`PlatformVipEarlyAccess` (`EarlyAccessEndsAt > SYSUTCDATETIME()`) على مستوى قاعدة البيانات.
    * **WhatsApp Update Broadcaster API:** توليد قوالب رسائل التحديث المنسقة بالعربية والإنجليزية (لآخر تحديث أسعار / إطلاق مرحلة / عرض) مع **Deep Link** مؤمّن للمشروع/المساعد الذكي، مع **حظر برمجي** يمنع إدراج تفاصيل أو روابط وحدات `MyVipPartnersOnly` أو `PlatformVipEarlyAccess` النشطة أو أي بيانات سرية داخل رسالة واتساب عامة.
  * **Web App:** لوحة Developer Dashboard (تصميم Donezo/Finnova)، معالج المشروعات والوحدات، **معالج `Smart AI Import` بـ3 خطوات (`Upload -> Preview & Diff -> Confirm`)**، شاشة إدارة **شركاء الـVIP الخاصين بي (`My VIP Partners`)** + محدد مستوى الظهور وتفعيل `Platform VIP Early Access` (24h/48h) مع عرض شارة `Verified VIP Badge`، وزر **"تجهيز رسالة واتساب للتحديث"** بنسخ فوري بضغطة واحدة.
  * **Mobile App:** لوحة Developer Mobile Overview، إضافة/تعديل المشروعات والوحدات، **رفع ملف Excel/CSV من الهاتف (`expo-document-picker`) ومراجعة الـ`Preview & Diff` وتأكيده من الموبايل**، التغيير السريع لسعر/حالة الوحدة بضغطتين، إدارة قائمة `My VIP Partners` وتفعيل `Platform VIP Early Access` (24/48 ساعة) من الموبايل، وزر **المشاركة المباشرة لرسالة التحديث إلى واتساب عبر `Native Share Sheet`**.
* **خطة الاختبار الإلزامية (Quality Gate — Backend + Web + Mobile):**
  * **اختبارات التزامن و`Smart AI Import` (`xUnit` + `Testcontainers.MsSql`):**
    1. اختبار `Preview & Diff` بملفات Excel/CSV مختلفة التنسيق والأعمدة (عربي/إنجليزي) والتحقق من عدم تعديل جدول `Units` مطلقاً قبل ضغط `Confirm`.
    2. اختبار **Atomic Commit & Full Rollback:** محاكاة فشل صف رقم 50 أو تعارض `ROWVERSION` أثناء الـConfirm والتأكد من **تراجع SQL Server عن كامل الدفعة (0 صفوف مُعدلة جزئياً)**.
    3. اختبار أمني ضد **Excel/CSV Formula Injection** (`=CMD|...`, `+HYPERLINK(...)`) والملفات الضخمة/التالفة.
    4. التحقق الآلي من تسجيل كل تغيير في `UnitPriceHistory` و`UnitStatusHistory` و`AuditLogs`.
  * **اختبارات `Dual VIP Visibility` والتوقيت التلقائي و`SQL Server RLS` (`Platform.SecurityTests` + `IntegrationTests`):**
    1. التأكد من عزل Developer A عن Developer B في الاستيراد والمشروعات وقوائم `My VIP Partners` ومنع IDOR.
    2. **اختبار التحويل التلقائي لـ`Platform VIP Early Access` (`Hangfire` + `TimeProvider`):** إنشاء وحدة بـ`EarlyAccessEndsAt`، التأكد أنها مخفية عن Brokerage عادية ومرئية لـ`IsPlatformVip = true` قبل انتهاء المدة، ثم تشغيل/اكتمال الـHangfire Job عند انتهاء المدة والتأكد من تحولها تلقائياً إلى **`Public`** وظهورها لجميع شركات التسويق وتسجيل العملية في `AuditLogs` (بدون تدخل يدوي).
    3. **اختبار حماية `IsPlatformVip`:** التأكد من رفض أي محاولة من شركة تسويق لتعديل `IsPlatformVip = true` لنفسها عبر API الملف الشخصي (Mass Assignment Protection).
  * **اختبارات `WhatsApp Update Broadcaster`:**
    1. التحقق من توليد نص عربي/إنجليزي صحيح مع Deep Link سليم وعدم تسرب أي حقول سرية أو تفاصيل وحدات `My VIP Partners` أو `Early Access` النشطة في نص الرسالة العامة.
  * **اختبارات الواجهة (`Playwright` Web + `Jest/RNTL` & `.maestro/02-developer-catalog.yaml` Mobile):** تغطية كاملة لرفع الملف ومعاينة الفروق والتأكيد والتراجع، إدارة `My VIP Partners` وتفعيل `Platform VIP Early Access` (24h/48h) وملاحظة تحول الحالة بعد الانتهاء، ومشاركة رسالة واتساب على الويب والموبايل بـRTL/LTR.
* **معيار القبول:** تحقق Scenario 3 + نجاح كامل اختبارات Smart Import (`Preview/Commit/Rollback`) وVisibility وWhatsApp Broadcaster بدون أي بيانات Mock إنتاجية.
* **درجة التعقيد:** Very High.

---

### PHASE 9 — Global Marketplace, Communities, Feed, Search, Visibility Enforcement & Deep-Link Teaser (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 165/165 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Marketplace` + `MarketplaceCatalogReader`):** موديول `mkt` مستقل بالكامل بـMigration رسمي (`MarketplaceSchemaAndRls`) وبذر 6 مجتمعات افتراضية وسياسة `SQL Server RLS` (`sec.MarketplaceIsolationPolicy`) تعزل `[mkt].[SavedItems]` بقيد `FILTER + BLOCK`، مع قراءة ثنائية الطبقة (`EF LINQ + SQL Server RLS` بدون `IsSystemBypass`) تطبق قواعد `Dual VIP` (`Public`, `SummaryOnly` بصفر تسريب للأكواد والأعداد، `MyVipPartnersOnly` ضد IDOR حتى من VIP الغرباء، و`PlatformVipEarlyAccess` بالانتهاء التلقائي عبر `Hangfire`), دليل المطورين وملفاتهم العامة، البحث والفلاتر، بطاقة المشاركة النظيفة للعميل (`share-card`)، المجتمعات والـFeed والمنشورات المثبتة، وحملات `Sponsored / Launch Boost` مع تتبع `Impressions / Clicks` يومياً ورفض المسودات/الـVIP وانتهاء تلقائي عبر `Hangfire`.
  * **Shared Core + Web + Mobile:** عقود TypeScript وترجمات ثنائية اللغة في `@yallabroker/core`، صفحات السوق العقاري والمشروع والمطور والمجتمعات والمحفوظات وإدارة المجتمعات (Lazy-Loaded على الويب) وتبويبات `Market` و`Saved` وشاشات التفاصيل والـDeep Link (`/p/:projectId`) و`Native Share Sheet` على الموبايل + تحديث نسخة Demo على GitHub Pages.
  * **الاختبارات الفعلية:** **165/165 Passed (100%)** (`105` Backend SQLite + `13` Real SQL Server 2022 RLS/Migrations عبر Docker + `47` Frontend/Mobile) + `0 Warnings` في Debug & Release + Vite Production & Demo Build + Expo Android Bundle (`1,542 modules`).
* **الهدف:** بناء السوق العقاري المركزي والمجتمعات والـFeed والبحث الفائق المتزامن لحظياً، مع تطبيق صارم لمستويات خصوصية المخزون (`Public / Summary Only / VIP`) ومسار جذب البروكرز عبر روابط واتساب (Deep Links) على الويب والموبايل.
* **المهام:**
  * **Backend:**
    * Directories (Developers / Projects / Units / Featured / Offers)، Communities + نواة Admin Communities CRUD، News Feed، Advanced Search & Filtering (SQL Server Full-Text + Composite Indexes)، Saved Projects & Units.
    * **قنوات الظهور المدفوعة (`Featured / Sponsored Slot` و`Pinned Sponsored Post`):**
      * تجهيز منطقة **`Featured / Sponsored Slot`** في أعلى الصفحة الرئيسية للـMarketplace للمشروعات/العروض ذات الحملة النشطة (`Status = Active AND StartsAt <= SYSUTCDATETIME() AND EndsAt > SYSUTCDATETIME()`) مع شارة واضحة (**`مميز / إطلاق جديد`**) وانتهاء تلقائي عبر `Hangfire`.
      * دعم تثبيت منشور الإطلاق (**`Pinned Sponsored Post`**) أعلى المجتمع المرتبط طوال فترة الحملة فقط، وإلغاء التثبيت تلقائياً عند انتهاء `EndsAt`.
      * نقاط تسجيل خفيفة لـ**`Impressions` و`Clicks`** (مجمّعة يومياً في `SponsoredCampaignDailyStats` دون إبطاء التصفح).
    * **تطبيق قواعد `Dual VIP Visibility` على مستوى SQL Server RLS والبحث:**
      * `Public`: عرض كامل بيانات الوحدة وسعرها وحالتها لجميع شركات التسويق المعتمدة.
      * `Summary Only`: إرجاع نماذج الوحدات و**"السعر يبدأ من..."** فقط مع **إخفاء كود الوحدة والعدد الدقيق للوحدات المتاحة** (بما يشمل إخفاءه من `totalCount` وFacets في البحث!).
      * **`My VIP Partners Only`:** لا تظهر الوحدات/المشروعات إلا للشركات المدرجة في `DeveloperPrivateVipPartners` / `InventoryVisibilityGrants` للمطور بفرض مزدوج في **EF Core + SQL Server RLS**.
      * **`Platform VIP Early Access`:** تظهر خلال فترة `EarlyAccessEndsAt > SYSUTCDATETIME()` للشركات التي تحمل `IsPlatformVip = true` فقط (مع عدّاد تنازلي للوقت المتبقي)، ثم تصبح متاحة تلقائياً لجميع الشركات كـ`Public` فور انتهاء المدة!
      * عرض شارة **"شركة VIP معتمدة" (`Verified VIP Badge`)** على ملفات شركات التسويق المشتركة في باقة VIP.
    * **Public Deep Link Teaser Endpoint (للـWhatsApp Broadcaster):** معالجة زيارات روابط واتساب؛ توجيه البروكر المسجل مباشرة داخل التطبيق (Universal/App Links) للمشروع أو الشات، وتوجيه البروكر غير المسجل لصفحة تعريفية عامة آمنة (بيانات تسويقية عامة فقط، صفر وحدات خاصة/VIP/Early Access) تحوّله مباشرة لتسجيل شركته.
  * **Web App:** Global Marketplace (متضمناً **`Featured / Sponsored Slot`** بشارة `مميز / إطلاق جديد` و**`Pinned Sponsored Post`** داخل المجتمعات)، شريط الفلاتر المتقدمة (Finnova Style)، عرض مخصص لبطاقات `Summary Only`، شارة `Private Partner VIP` و`⚡ VIP Early Access` مع عدّاد الوقت المتبقي، شارة `Verified VIP Badge` على ملفات شركات التسويق، وصفحة الهبوط السريعة للزائر القادم من رابط واتساب.
  * **Mobile App:** تجربة **Marketplace Mobile-First** سريعة (متضمنة **`Featured / Sponsored Slot`** بشارة `مميز / إطلاق جديد` و**`Pinned Sponsored Post`** في المجتمعات مع تتبع `Impressions/Clicks`، بحث فوري + Filter Bottom Sheet، دعم عرض `Summary Only` و`My VIP Partners` و`⚡ VIP Early Access` مع العدّاد، شارة `Verified VIP Badge`، المجتمعات والـFeed، الحفظ بضغطة، فتح **Deep Links القادمة من واتساب** داخل التطبيق مباشرة عبر `Expo Router`، ومشاركة بطاقة الوحدة النظيفة للعميل المشتري).
* **خطة الاختبار الإلزامية (Quality Gate — Security, RLS, Early Access Timing, Search, Web & Mobile):**
  * **اختبار عزل `My VIP Partners Only` (إجباري — `Platform.SecurityTests` على `Testcontainers.MsSql`):**
    1. مطور يضيف **Brokerage A** فقط إلى `DeveloperPrivateVipPartners` وينشئ وحدة بحالة `MyVipPartnersOnly`.
    2. محاولة **Brokerage B** (حتى لو كانت `IsPlatformVip = true`!) الوصول للوحدة عبر: (أ) قوائم Marketplace، (ب) البحث المتقدم والـFacets، (ج) طلب مباشر بالـ`UnitId` (`GET /api/v1/units/{id}` — IDOR)، (د) حفظ الوحدة (`POST /saved-units/{id}`), (هـ) استعلام SQL مباشر تحت `SESSION_CONTEXT` لـBrokerage B -> **يجب فشل كل المحاولات 100% (404/Empty)** بينما تنجح لـBrokerage A!
  * **اختبار `Platform VIP Early Access` وانتهاء المدة تلقائياً (Backend + Web + Mobile):**
    1. إنشاء وحدة `PlatformVipEarlyAccess` لمدة محددة (`EarlyAccessEndsAt`).
    2. **قبل انتهاء المدة:** التأكد من ظهورها لـBrokerage VIP (`IsPlatformVip = true`) على الويب والموبايل، وفشل وصول Brokerage عادية (`IsPlatformVip = false`) عبر الـAPI والبحث والـIDOR (404/Empty).
    3. **بعد انتهاء المدة وتشغيل Hangfire Job:** التأكد من تحول الوحدة تلقائياً إلى **`Public`** وظهورها للـBrokerage العادية في Marketplace والبحث على **Web (`Playwright`) وMobile (`Jest/RNTL` + `.maestro/03-marketplace-search.yaml`)** دون أي تدخل يدوي!
  * **اختبار منع تسرب الأعداد في `Summary Only`:** التأكد من عدم إرجاع أي `UnitCode` أو `ExactAvailableCount` في JSON الاستجابة أو `totalCount` للبحث.
  * **اختبار مسار `WhatsApp Deep Link`:** اختبار فتح الرابط لبروكر مسجل مقابل زائر غير مسجل (مع منع تسرب أي بيانات خاصة أو VIP/Early Access).
  * **اختبار الأداء والواجهة (`Featured / Pinned Sponsored` + Search):** التحقق من ظهور `Featured / Sponsored Slot` بشارة `مميز / إطلاق جديد` و`Pinned Sponsored Post` خلال فترة الحملة فقط واختفائهما فور انتهاء `EndsAt`، ودقة تسجيل `Impressions/Clicks`، وأداء البحث على 50,000+ وحدة اختبارية + Playwright (Web) + Jest/RNTL & `.maestro/03-marketplace-search.yaml` (Mobile).
* **درجة التعقيد:** Very High.

---

### PHASE 10 — Following System, SignalR & Real-Time + Priority VIP Push Notifications (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 170/170 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Notifications` — Schema `ntf`):** نظام المتابعة (`DeveloperFollows`)، محرك الإشعارات الموحد (`NotificationDispatchEngine` + `OutboxDispatcher` متعدد المشتركين + `Hangfire`)، توجيه `Dual VIP` الذكي (`VipEarlyAccess` لـ`IsPlatformVip = true` فقط قبل انتهاء الوقت ثم إطلاق عام تلقائي عبر `EarlyAccessReleaser`؛ `PrivateVipInventory` لشركاء المطور الخاصين فقط؛ ومنع تسريب الأكواد والأعداد لـ`SummaryOnly`)، إعادة استخدام نفس المحرك لإشعار **`SponsoredLaunchBoost`** مع استهداف المجتمعات وقفل **`Anti-Spam Daily Limit` الذري** (`SQL Server sp_getapplock` + قيد `UNIQUE (DispatchDateUtc, SequenceNumber)` + سجل تدقيق إداري)، `SignalR Hub` (`/hubs/notifications`) + `StackExchangeRedis` Backplane (مع `MessagePack 2.5.307` و`10.0.16` بـ0 ثغرات)، `ExpoPushNotificationSender` مع إلغاء فوري لـ`PushDeviceTokens` عند الخروج أو تعطيل/حذف الموظف، وسياسة **`SQL Server RLS` (`sec.NotificationsIsolationPolicy`)** تعزل كل الجداول على مستوى `(TenantId + UserId)` بقيد `FILTER + BLOCK`.
  * **Shared Core + Web + Mobile:** عميل `@microsoft/signalr` في `@yallabroker/core`، جرس الإشعارات اللحظي ومركز الإشعارات والتفضيلات وأزرار المتابعة ولوحة تحكم حصة `Launch Boost Anti-Spam` على الويب (Lazy-Loaded)، وتبويب الإشعارات + المتابعة + تسجيل/إلغاء `Push Token` + الـ`Deep Links` على الموبايل + تحديث عرض الشركاء التفاعلي على GitHub Pages (58% — 11/19 مرحلة).
  * **الاختبارات الفعلية:** **170/170 Passed (100%)** (`107` Backend SQLite + `14` Real SQL Server 2022 RLS/Migrations عبر Docker + `49` Frontend/Mobile) + `0 Warnings` في Debug & Release + Vite Production & Demo Build + Expo Android Bundle.
* **الهدف:** ربط شركات التسويق والوسطاء بالمطورين عبر المتابعة والإشعارات الفورية داخل التطبيق وإشعارات Push الأصلية على الموبايل مع احترام صارم لقواعد الإطلاق المبكر (`Platform VIP Early Access`) و`My VIP Partners`.
* **المهام:**
  * **Backend:** Follow/Unfollow Developers، محرك الإشعارات لجميع الأحداث الـ15 (PART 11) + **توجيه إشعارات `Dual VIP` الذكي** عبر Transactional Outbox + Hangfire:
    * عند نشر وحدة **`Platform VIP Early Access`**: إرسال **Priority Push Notification فورية (`⚡ إطلاق مبكر VIP`)** لشركات التسويق الحاملة لـ`IsPlatformVip = true` فقط، وتأجيل إشعار المتابعين العاديين تلقائياً حتى ينفذ `Hangfire` تحويلها إلى `Public` عند `EarlyAccessEndsAt`!
    * عند نشر وحدة **`My VIP Partners Only`**: إرسال إشعار حصري لشركاء المطور الخاصين فقط (عدم إرسال أي إشعار لغيرهم).
    * **إعادة استخدام محرك الإشعارات لإعلانات الإطلاق (`SponsoredLaunchBoost` — بدون بناء نظام إشعارات جديد!):** إضافة نوع الحدث `SponsoredLaunchBoost` إلى نفس محرك `Transactional Outbox + Hangfire + SignalR + FCM/APNs Push + Deep Links` القائم، مع دعم **الاستهداف الجغرافي/المجتمعي** (إرسال لجميع شركات التسويق/البروكرز أو المستهدفين في منطقة/مجتمع محدد) وفرض **`Anti-Spam Daily Limit`** ذرياً في SQL Server (**إشعار ترويجي واحد فقط يومياً على مستوى المنصة** كافتراضي قابل للتعديل من إعدادات المنصة) وفتح صفحة المشروع مباشرة عبر `Deep Link`.
    * Notification Preferences، Unread Counter، Deep Links، SignalR + Redis Backplane، وتسجيل **Mobile Push Tokens (FCM/APNs)**.
  * **Web App:** أزرار Follow/Unfollow، Notification Center (بتمييز بصري لإشعارات `VIP Early Access` و`Private VIP` و`SponsoredLaunchBoost` مع فتح مباشر للمشروع)، عداد غير المقروء الفوري، وتفضيلات الإشعارات.
  * **Mobile App:** Follow/Unfollow، استقبال **Push Notifications أصلية (بما فيها تنبيهات الإطلاق المبكر لباقة VIP وإشعارات `SponsoredLaunchBoost`)** تفتح الشاشة/المشروع المرتبط مباشرة عبر **Deep Linking**، شاشة الإشعارات والتفضيلات.
* **خطة الاختبار:** اختبار Fan-out بدون إبطاء، اختبار SignalR + Push Dispatch (مع Mock FCM في CI)، **اختبار عزل الإشعارات لـ`Dual VIP`** (عدم وصول إشعار Early Access لغير VIP قبل انتهاء المدة ووصول الإشعار العام بعد تحولها إلى `Public`، وعدم وصول `My VIP Partners` لغير الشركاء)، **اختبار `Anti-Spam Daily Limit` لإشعار `SponsoredLaunchBoost`** (نجاح الإشعار الأول يومياً ورفض الإشعار الثاني في نفس اليوم حتى مع محاولتين متزامنتين، واحترام الاستهداف حسب المجتمع، وفتح الـ`Deep Link` مباشرة لصفحة المشروع على Web وMobile)، واختبار Scenario 4 كاملاً على Web + Mobile (`.maestro/04-follow-notifications.yaml`).
* **درجة التعقيد:** Medium–High.

---

### PHASE 11 — Brokerage Dashboard & Personal Broker Workspace (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 175/175 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Brokerage` — Schema `brk`):** كيان وملف شركة التسويق (`BrokerageProfile`) مع Migration رسمي (`BrokerageSchemaAndRls`) وسياسة **`SQL Server RLS` (`sec.BrokerageIsolationPolicy` `FILTER + BLOCK`)**، عقود قراءة معزولة عبر الموديولات (`IBrokerageCompanyReader`، `IBrokerageTeamScopeReader`، `IMarketplaceBrokerageReader`، `INotificationsBrokerageReader`)، لوحة مؤشرات حقيقية 100% بلا أي Mock Data (`GET /api/v1/brokerage/overview`) مع تسجيل نشاط فعلي في `aud.ActivityLogs` عند المتابعة والحفظ وتحديث الملف، المساحة الشخصية للوسيط (`GET /api/v1/brokerage/workspace`)، حماية صارمة ضد `Mass Assignment` (لا يمكن للشركة منح نفسها `IsPlatformVip`)، وإشراف فريق محمي بالـBackend عبر `IPermissionEvaluator` بنطاقات **`Own` / `Team` / `Company`** مع حظر أي محاولة IDOR عبر `?userId=` بـ`403 DATA_SCOPE_FORBIDDEN` + تسجيل `SECURITY_DATA_SCOPE_VIOLATION_BLOCKED` في `AuditLogs`.
  * **Shared Core + Web + Mobile:** عميل TypeScript ونصوص EN/AR في `@yallabroker/core`، صفحات ويب محمّلة كسولاً (`BrokerageOverviewPage`، `BrokerageWorkspacePage`، `BrokerageProfilePage`) مع هبوط تلقائي لشركات التسويق على `/portal/brokerage`، شاشات الموبايل الميدانية (`BrokerHomeTabScreen` و`BrokerageProfileScreen`) مع هبوط تلقائي على `/broker-home`، وتحديث عرض الشركاء التفاعلي على GitHub Pages (`63%` — `12/19` مرحلة).
  * **الاختبارات الفعلية:** **175/175 Passed (100%)** (`109` Backend SQLite + `15` Real SQL Server 2022 RLS/Migrations عبر Docker + `51` Frontend/Mobile: `23` Core + `10` UI + `8` Web + `10` Mobile) + `0 Warnings` في Debug & Release + Vite Production & Demo Build + Expo Android Bundle (`1,579 modules`).
* **الهدف:** بناء بيئة العمل الكاملة لشركة التسويق والمساحة الشخصية لكل Broker على الويب والموبايل ببيانات حقيقية 100%.
* **المهام:**
  * **Backend:** Brokerage Overview KPIs، Brokerage Profile، Broker Personal Dashboard APIs (My Followed, My Saved, My Notifications, My Activity) مع تطبيق صلاحيات النطاق (Own vs Team vs Company).
  * **Web App:** Brokerage Layout، Developer Discovery، Personal Workspace، متابعة نشاط فريق التسويق حسب الصلاحية.
  * **Mobile App:** الواجهة الرئيسية للوسيط في الميدان (**Broker Home**) تعرض متابعاته ومحفوظاته وأحدث التنبيهات والوصول السريع للمطورين والمحادثات، ولوحة إشراف مصغرة لمدير المبيعات حسب صلاحياته.
* **خطة الاختبار:** اختبار تباين العرض حسب الصلاحية، عزل Brokerage A عن Brokerage B، واختبارات Web + Mobile (`.maestro/05-brokerage-workspace.yaml`).
* **درجة التعقيد:** Medium.

---

### PHASE 12 — Chat Infrastructure, AI Webhooks & Human Takeover (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 187/187 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Chat` — Schema `cht`):** 7 جداول كاملة (`Conversations`, `ConversationTakeoverLogs`, `ChatMessages`, `ChatMessageAttachments`, `AiAgentConfigurations`, `WebhookEvents`, `WebhookDeliveries`) مع Migration رسمي (`ChatSchemaAndRls`) وسياسة **`SQL Server RLS` (`sec.ChatIsolationPolicy` `FILTER + BLOCK`)** ثنائية العزل للمحادثات وفردية العزل لإعدادات الـAI والـWebhooks، مرفقات S3/RustFS مع فحص **Magic Bytes** (صور، صوت/Voice Notes، PDF/DOCX/XLSX، فيديو)، `SignalR ChatHub` (`/hubs/chat`)، **Zero-Trust AI Webhooks** (`HMAC-SHA256` بـ`FixedTimeEquals` ونافذة `±300s`، منع التكرار عبر `UQ_WebhookEvents_Tenant_Direction_IdempotencyKey`، إعادة محاولة بـExponential Backoff عبر Hangfire + صندوق طوارئ `DLQ` مع Replay)، **بوابة المخزون الحي للـAI (`Authorized AI Live Inventory Gateway`)** التي تنفّذ `IMarketplaceCatalogReader` + `SQL Server RLS` تحت هوية شركة التسويق الموثّقة بدون `SystemBypass` لضمان عزل `Dual VIP` و`SummaryOnly`، **حارس سباق التدخل البشري** (`202 Accepted suppressed_human_active` لمنع تضارب ردود الـAI أثناء `HumanActive`)، **Mock AI Sandbox** مدمج للاختبار الحي، وربط الإشعارات الموحّدة (`Phase 10`) ومؤشرات الشات الحية في لوحة المطور وشركة التسويق.
  * **Shared Core + Web + Mobile:** عميل `chatApi` + `connectChatHub` SignalR ونصوص EN/AR وDeep Links (`/portal/chat/{id}` -> `/chat/{id}`) في `@yallabroker/core`، واجهة ويب من 3 أعمدة (`ChatInboxPage`) + لوحة شات المطور الحية (`DeveloperChatDashboardPage`) + إعدادات المساعد وتدوير مفتاح HMAC وسجل التسليم (`AiAgentSettingsPage`) محمّلة كسولاً بالكامل، شاشات الموبايل (`ChatTabScreen` و`MobileChatConversationScreen`) بالرسائل والمرفقات/الرسائل الصوتية وزر **Human Takeover** الفوري، وتحديث عرض الشركاء التفاعلي على GitHub Pages (`68%` — `13/19` مرحلة).
  * **الاختبارات الفعلية:** **187/187 Passed (100%)** (`117` Backend SQLite + `16` Real SQL Server 2022 RLS/Migrations عبر Docker + `54` Frontend/Mobile: `23` Core + `10` UI + `10` Web + `11` Mobile) + `0 Warnings` في Debug & Release + Vite Production & Demo Build + Expo Android Bundle (`1,583 modules`).
* **الهدف:** بناء منظومة المحادثات الحية، والتكامل المعزول مع فريق AI Automation، والتدخل البشري الشفاف على الويب والموبايل.
* **المهام:**
  * **Backend:** Conversations & Extensible Message Types (نص، صور، صوت/تسجيل صوتي، مستندات، فيديو)، SignalR Realtime + Typing + Delivery/Read Status، بوابة Webhooks (HMAC-SHA256، Idempotency، Duplicate Protection، Exponential Backoff، Timeout، DLQ، Delivery History)، عزل صارم للـAI Agents (التحقق من هوية الشركة بمفتاح مستقل لكل Tenant + **تمرير `BrokerageTenantId` الموثّق من المحادثة لالتزام الـAI بسياسة `Public / Summary Only / VIP` وعدم تسريب وحدات `VIP` لوسيط غير مخوّل**)، ومنطق **Human Takeover / Handback** (`AI Active`, `Waiting for Human`, `Human Active`, `Closed`, `Archived`) مع منع تضارب رسائل الـAI أثناء التدخل البشري + بناء **Mock AI Automation Sandbox Server** للاختبار الحقيقي.
  * **Web App:** واجهة المحادثات ثلاثية الأعمدة (`ChatFlow` style) + لوحة Developer Live Chat Dashboard (إحصائيات نشطة، استلام/إعادة المحادثة، اللوحة السياقية للوحدة والملفات).
  * **Mobile App:** شاشة محادثات أصلية سريعة بـ**تسجيل صوتي بالضغط المطوّل (`expo-av`)**، التقاط وإرسال صور ومستندات، معاينة PDF/صور، عرض شفاف لهوية **AI Assistant** مقابل **اسم الموظف البشري**، وتمكين موظف المطور من استلام المحادثة (**Human Takeover**) والرد من هاتفه فوراً!
* **خطة الاختبار:** جميع اختبارات PART 21.6 (Duplicate Webhooks، Invalid Signatures، Timeout/Retry/DLQ، Wrong Tenant Agent Spoofing، **اختبار منع AI Agent من تسريب وحدة `VIP` أو عدد دقيق لـ`Summary Only` إلى Brokerage غير مصرح لها عبر التحقق من `ConversationId/BrokerageTenantId`**، Human Takeover Race Condition، وجميع أنواع المرفقات) + Scenario 5 على Web + Mobile (`.maestro/06-ai-chat-takeover.yaml`).
* **درجة التعقيد:** Very High.

---

### PHASE 13 — Leads (CIL), Deals Management & My Business Pipeline (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 197/197 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Crm` — Schema `crm`):** 7 جداول كاملة (`Leads`, `LeadNotes`, `LeadHistory`, `Deals`, `DealNotes`, `DealHistory`, `DealDocuments`) مع Migration رسمي (`CrmSchemaAndRls`) وسياسة **`SQL Server RLS` (`sec.CrmIsolationPolicy` `FILTER + BLOCK`)** مزوّدة بدالة `sec.fn_CrmNoteVisibilityPredicate` التي تمنع تسرب الملاحظات والمستندات الداخلية للمطور (`IsInternal = 1`) إلى شركات التسويق على مستوى محرك قاعدة البيانات نفسه حتى مع `IgnoreQueryFilters()`، وإصدار **إيصال التوقيت الموثق (`CIL-yyyyMMdd-XXXXXX` + `SubmittedAtUtc`)** غير القابل للتعديل، وقفل الحقول الأساسية للعميل على البروكر بعد قرار المطور (`409 LEAD_CORE_LOCKED`) مع السماح المستمر بإضافة ملاحظات المتابعة، ودورة حياة **الصفقة الـ11 مرحلة** (`NewLead` إلى `Sold/Lost/Rejected`) مع قفل ذري للوحدة في `Platform.Modules.Catalog` (`ICatalogUnitLifecycleWriter` عبر `ExecuteUpdateAsync` + `ROWVERSION` لمنع الحجز المزدوج بـ`409 UNIT_ALREADY_LOCKED`)، وربط الإشعارات الموحدة (`Phase 10`) ومؤشرات الـCRM الحقيقية 100% داخل كل من `BrokerageOverviewDto` و`DeveloperOverview`.
  * **Shared Core + Web + Mobile:** عميل `crmApi` ونصوص EN/AR ورموز الأخطاء وروابط الـDeep Links (`/portal/pipeline?leadId=`, `/portal/crm/deals/{id}`) في `@yallabroker/core`، صفحات الويب المحمّلة كسولاً (`CrmLeadsPage`, `CrmDealsPage`, `PipelinePage`, `RegisterCilModal`) + زر **"تسجيل عميل (CIL)"** السريع من صفحة المشروع + المؤشرات الحية في لوحتي المطور وشركة التسويق، وشاشات الموبايل (`PipelineTabScreen`, `RegisterLeadScreen` خلال 20 ثانية مع إصدار ومشاركة الإيصال الموثق، `MobileLeadDetailScreen`, `MobileDealDetailScreen`)، وتحديث عرض الشركاء التفاعلي على GitHub Pages (**`74%` — `14/19` مرحلة**).
  * **الاختبارات الفعلية:** **197/197 Passed (100%)** (`122` Backend SQLite + `17` Real SQL Server 2022 RLS/Migrations عبر Docker + `58` Frontend/Mobile: `24` Core + `10` UI + `12` Web + `12` Mobile) + `0 Warnings` في Debug & Release + Vite Production (`2,970 modules`) & Demo Build + Expo Android Bundle (`1,590 modules`, `4.1 MB`).
* **الهدف:** إدارة دورة حياة العملاء (Leads/CIL) والصفقات (Deals) وربطها بالـDeveloper CRM وBrokerage My Business Pipeline على الويب والموبايل.
* **المهام:**
  * **Backend:** Lead Registration بختم زمني محمي (Immutable Submission Timestamp)، قبول/رفض/طلب تحديث، تعيين موظف، تحويل لـDeal، دورة حياة الصفقة الكاملة مع تحديث ذري لحالة الوحدة عبر `ROWVERSION`، فصل صارم للملاحظات الداخلية للمطور (لا تُرسل إطلاقاً للوسيط)، تحديثات الـBroker في الحدود المسموحة، وإشعارات + Audit Logs لكل خطوة.
  * **Web App:** Developer CRM View (جدول + تفاصيل Master-Detail)، Brokerage **My Business Pipeline** بكل الفلاتر (المطور، المشروع، الوحدة، الحالة، التاريخ، الموظف)، وتحديث الـOverview KPIs بأرقام الـLeads والـDeals الحقيقية.
  * **Mobile App:** تسجيل **Lead (CIL) سريع من الموبايل خلال 20 ثانية** مع إيصال مرجعي بالوقت، متابعة **My Business Pipeline** للوسيط مع إضافة ملاحظات، وتمكين موظف المطور من قبول/رفض/تحديث Lead أو Deal من الموبايل مع إشعار فوري للوسيط.
* **خطة الاختبار:** DTO Projection Security Tests (تأكيد عدم تسرب `InternalNotes` أبداً)، اختبار التزامن عند ربط صفقة بوحدة، واختبار Scenarios 6 & 7 على Web + Mobile (`.maestro/07-leads-deals-pipeline.yaml`).
* **درجة التعقيد:** Very High.

---

### PHASE 14 — Commission Management Engine (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 207/207 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Commissions` — Schema `com`):** 5 جداول كاملة (`CommissionPlans`, `CommissionRules`, `CommissionRecords`, `CommissionPayments`, `CommissionHistory`) مع قيود `DECIMAL(18,2)` و`DECIMAL(6,4)` و`CHECK Constraints` (`Amount > 0`, `PaidAmount <= TotalCommissionAmount`) وMigration رسمي (`CommissionsSchemaAndRls`)، وسياسة **`SQL Server RLS` (`sec.CommissionsIsolationPolicy` `FILTER + BLOCK`)** تفرض سيادة المطور 100% (الخطط والقواعد للمطور فقط؛ شركة التسويق تقرأ فقط السجلات والدفعات المعلنة `IsDisclosedToBrokerage = 1` بدون `IsInternalOnly` ولا ملاحظات مالية داخلية؛ و`BLOCK PREDICATE` يمنع أي كتابة من شركات التسويق أو `Platform Admin` حتى عبر Raw SQL)، ومحرك حسبة دقيق (`CommissionCalculator`) يدعم كل الأبعاد الـ6 (المشروع، شركة التسويق، نوع الوحدة، وحدة محددة، شريحة قيمة الصفقة، والنسبة الثابتة/المئوية) + العروض المؤقتة، وتنقية CSV ضد `Formula Injection`، وربط الإشعارات الموحدة (`Phase 10`) وعقد القراءة من `CRM` (`ICrmDealCommissionReader`).
  * **Shared Core + Web + Mobile:** عميل `commissionsApi` ونصوص EN/AR ورسائل الأخطاء وروابط الـDeep Links (`/portal/commissions?recordId=` -> `/commissions/{id}`) في `@yallabroker/core`، شاشة الويب المحمّلة كسولاً (`CommissionsPage` للمطور بإدارة الخطط والقواعد والسجلات والاعتماد والدفعات الجزئية/الكاملة وتصدير CSV + عرض قراءة فقط لشركة التسويق)، شاشات الموبايل (`commissions/index.tsx` و`commissions/[id].tsx` مع الاعتماد السريع وتسجيل الدفعة من الهاتف للمطور)، وتحديث عرض الشركاء التفاعلي على GitHub Pages (**`79%` — `15/19` مرحلة**).
  * **الاختبارات الفعلية:** **207/207 Passed (100%)** (`128` Backend SQLite + `18` Real SQL Server 2022 RLS/Migrations عبر Docker + `61` Frontend/Mobile: `24` Core + `10` UI + `14` Web + `13` Mobile) + `0 Warnings` في Debug & Release + Vite Production (`2,975 modules`) & Demo Build + Expo Android Bundle (`1,594 modules`, `4.1 MB`).
* **الهدف:** تمكين المطور من إدارة قواعد العمولات والاستحقاق وسجلات الصرف بدقة مالية كاملة ودون أي تدخل أو استقطاع من المنصة.
* **المهام:**
  * **Backend:** Commission Plans & Rules (بالمشروع، شركة التسويق، الوحدة، النوع، قيمة الصفقة، ثابتة/نسبة، عروض مؤقتة)، Commission Records المرتبطة بالصفقات، حالات العمولة (`Pending` إلى `Paid/Cancelled`)، Payment Records، وCommission History باستخدام `DECIMAL(18,2)` حصراً.
  * **Web App:** إدارة خطط وقواعد العمولات، تسجيل الاستحقاق والدفعات، وسجل العمولات الكامل للمطور (وعرض المصرح به فقط لشركة التسويق).
  * **Mobile App:** عرض سجلات العمولات وحالاتها وتاريخ الدفعات للمطور ولصاحب شركة التسويق (وفق الصلاحية)، مع إمكانية تحديث حالة الاستحقاق/تسجيل دفعة سريعة للمخولين لدى المطور.
* **خطة الاختبار:** اختبارات حسابية شاملة لكل القواعد والدفعات الجزئية والكاملة، اختبارات منع تعديل/وصول غير المطور، وScenario 8 على Web + Mobile (`.maestro/08-commissions.yaml`).
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

---

### PHASE 15 — Knowledge Center (AI Sources) & Enterprise Reports (Web + Mobile) *(مكتمل 100% ✅ — Backend + Shared Core + Web + Mobile + SQL Server 2022 RLS + 218/218 Tests)*
* **المنجز الفعلي ✅:**
  * **Backend (`Platform.Modules.Knowledge` — Schema `knw`):** 3 جداول كاملة (`KnowledgeDocuments`, `KnowledgeDocumentVersions`, `WhatsAppLinkEvents`) بـMigration رسمي (`KnowledgeSchemaAndRls`)، وسياسة **`SQL Server RLS` (`sec.KnowledgeIsolationPolicy` `FILTER + BLOCK`)** تفرض عزل `Dual-VIP` وحجب `InternalOnly` تماماً عن شركات التسويق ومنع أي كتابة من غير المطور (`Brokerage` أو `Platform Admin`) حتى عبر Raw SQL؛ ورفع ملفات `S3 Presigned` بفحص **Magic Bytes** حتى `25 MB` وسجل إصدارات (`v1, v2...`)؛ و**بوابة قراءة AI معزولة (`GET /api/v1/ai-gateway/knowledge`)** موقعة بـ`HMAC-SHA256` ومحصورة في `IsAiSourceEnabled = true` مع تطبيق `Dual-VIP` و`InternalOnly` وحظر انتحال المحادثات (`403 AI_TENANT_MISMATCH` + `AuditLog`)؛ و**محرك تقارير حي 100% (`EnterpriseReportsService`)** يقرأ عبر عقود معزولة من `Catalog`, `CRM`, `Commissions`, `Chat`, و`WhatsAppLinkEvents` (فعالية روابط واتساب + `DataScope: Own/Team/Company` + تصدير CSV منقّى ضد `Formula Injection` ومقفل بـ`reports.export` ومسجّل في `aud.AuditLogs`).
  * **Shared Core + Web + Mobile:** عميل `knowledgeApi` و`reportsApi` ونصوص EN/AR وDeep Links (`/portal/knowledge?docId=` -> `/knowledge/{id}` و`/portal/reports` -> `/reports`) في `@yallabroker/core`، شاشات الويب المحمّلة كسولاً (`KnowledgeCenterPage` للمطور والوسيط + `ReportsPage` بمؤشرات حية ورسوم بيانية تفاعلية وتقرير فعالية واتساب وزر الطباعة وتصدير CSV الآمن)، شاشات الموبايل (`knowledge/index.tsx`, `knowledge/[id].tsx` بالمشاركة الأصلية `Share.share` وتبديل مصدر الـAI، و`reports/index.tsx` لملخصات الأداء السريعة)، وتحديث عرض الشركاء التفاعلي على GitHub Pages (**`84%` — `16/19` مرحلة**).
  * **الاختبارات الفعلية:** **218/218 Passed (100%)** (`134` Backend SQLite + `19` Real SQL Server 2022 RLS/Migrations عبر Docker + `65` Frontend/Mobile: `24` Core + `10` UI + `17` Web + `14` Mobile) + `0 Warnings` في Release (`16/16` مشاريع) + `0 TS/ESLint Errors` + Vite Production (`2,984 modules`) & Demo Build + Expo Android Bundle (`1,599 modules`, `4.2 MB`).
* **الهدف:** مركز المعرفة الرسمي لكل شركة (مع APIs معزولة لفريق AI Automation) والتقارير والتحليلات.
* **المهام:**
  * **Backend:** Knowledge Center (Brochures, Price Lists, Payment Plans, FAQs, Sales Guidelines + تصنيف وإصدارات وصلاحيات)، **Authorized AI Read & Live Inventory APIs المعزولة لكل Tenant مع تطبيق صارم لسياسات `Public / Summary Only / VIP` حسب هوية الـBrokerage السائلة**، واستعلامات التقارير المحسّنة (أداء الموظفين، المطور، شركة التسويق، النشاط، وتحليلات فعالية روابط `WhatsApp Broadcaster`) مع تصدير CSV/Excel/PDF.
  * **Web App:** مكتبة مركز المعرفة، ولوحات التقارير والرسوم البيانية التفاعلية والتصدير.
  * **Mobile App:** تصفح ومعاينة ومشاركة ملفات Knowledge Center المصرح بها (بروشورات/قوائم أسعار) بسرعة من الموبايل، وعرض ملخصات التقارير ومؤشرات الأداء المتجاوبة.
* **خطة الاختبار:** اختبارات عزل Knowledge & Live Inventory APIs بين AI Agents المختلفة + **التأكد من حجب وحدات `VIP` ومستنداتها وأعداد `Summary Only` الدقيقة عن أي AI Request يخص شركة تسويق غير مصرح لها**، صلاحية `Export`، أداء استعلامات التقارير، وWeb + Mobile Tests (`.maestro/09-knowledge-reports.yaml`).
* **درجة التعقيد:** Medium–High.

---

### PHASE 16 — Full Platform Administration Control Center & Sponsored Launch Boost (Web + Mobile Admin Lite)
* **الهدف:** استكمال لوحة الإدارة المركزية الشاملة لحوكمة المنصة ومراقبتها وإدارة **حملات الإطلاق المدفوعة (`Sponsored / Launch Boost`)** دون التدخل في القرارات التجارية للشركات.
* **المهام:**
  * **Backend:**
    * Companies Governance الكامل، Custom Platform Admin Roles/Permissions، Content Moderation، إعلانات المنصة العامة، Platform Analytics الشاملة، System Monitoring (Logs، Failed Webhooks & DLQ Replay، Hangfire Jobs، Health/Errors)، و**Admin Audit Logs** الإلزامية، مع قيد برمجي يمنع Admin من تعديل عمولات أو صفقات الشركات.
    * **Sponsored / Launch Boost Campaign Manager:** إنشاء، جدولة (`StartsAt / EndsAt`)، تفعيل، وإيقاف حملات لمشروعات أو عروض مطور معتمد، مع:
      1. تفعيل تلقائي لـ`Featured / Sponsored Slot` في Marketplace و`Pinned Sponsored Post` في المجتمع (`Phase 9`)، وإنهائهما تلقائياً عند `EndsAt` عبر **`Hangfire.SqlServer`**.
      2. إطلاق إشعار **`SponsoredLaunchBoost`** عبر **إعادة استخدام محرك إشعارات `Phase 10` القائم** (بدون أي نظام إشعارات منفصل!) مع الاستهداف حسب المنطقة/المجتمع والالتزام الذري بـ**`Anti-Spam Daily Limit`** (إشعار ترويجي واحد يومياً قابل للتعديل من إعدادات المنصة).
      3. قيد أمان صارم يمنع إنشاء أو تفعيل حملة لمشروع مسودة (`Draft`) أو مطور موقوف (`Suspended`) أو عنصر خاص (`My VIP Partners Only` / `Early Access` نشط).
      4. لوحة إحصائيات الحملة (**`Impressions`، `Clicks`، ونسبة النقر `CTR`**) قابلة للعرض والتصدير لمشاركتها مع المطور، مع تسجيل إلزامي لكل إنشاء/تعديل/تفعيل/إيقاف حملة في **`Admin Audit Logs`**.
  * **Web App:** لوحة Platform Admin الكاملة بكافة شاشات المراقبة والحوكمة + **شاشة إدارة حملات `Sponsored / Launch Boost`** (الجدولة، اختيار القنوات الـ3، ضبط حد `Anti-Spam` اليومي، وعرض تقارير `Impressions / Clicks`).
  * **Mobile App:** **Admin Mode (Mobile Lite)** لمسؤولي المنصة لمتابعة الطلبات المعلقة (`Approve/Reject/Suspend`)، ومراقبة وإيقاف حملات `Launch Boost` النشطة عند الضرورة واستعراض ملخص `Impressions/Clicks`، وتلقي تنبيهات الأعطال الحرجة أو المحتوى المبلّغ عنه مع تسجيل كل إجراء في `Admin Audit Logs`.
* **خطة الاختبار الإلزامية (Quality Gate — Backend + Web + Mobile):**
  * اختبار **Scenario 11** بالكامل + اختبار أمني لفرض الحياد التجاري (منع Admin من تعديل عمولة/صفقة).
  * **اختبار `Anti-Spam Daily Limit` (`xUnit` + `Testcontainers.MsSql`):** التحقق من السماح بإشعار `SponsoredLaunchBoost` واحد يومياً فقط على مستوى المنصة ورفض الإشعار الثاني في نفس اليوم (حتى في حالة إرسال متزامن من مديرَين!)، والتحقق من استجابة النظام عند تعديل الحد من إعدادات المنصة.
  * **اختبار انتهاء الحملة تلقائياً (`Hangfire` + `TimeProvider`):** التحقق من اختفاء `Featured / Sponsored Slot` وإلغاء تثبيت `Pinned Sponsored Post` تلقائياً عند بلوغ `EndsAt` دون تدخل يدوي.
  * **اختبار منع تسريب المحتوى الخاص:** رفض إنشاء حملة على مشروع `Draft` أو مطور `Suspended` أو مخزون `VIP`.
  * **اختبار `Admin Audit Log`:** التأكد من تسجيل كل إجراء (إنشاء/تفعيل/جدولة/إيقاف/تغيير حد Anti-Spam) بسجل غير قابل للتعديل أو الحذف.
  * **اختبار الـ`Deep Link` و`Impressions / Clicks` على Web (`Playwright`) وMobile (`Jest/RNTL` + `.maestro/10-platform-admin.yaml`):** استقبال إشعار `SponsoredLaunchBoost` والضغط عليه لفتح صفحة المشروع مباشرة، والتحقق من زيادة عدّاد `Impressions` و`Clicks` بدقة.
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

---

### PHASE 17 — Full System Testing, Security Hardening & Load Testing (Web + Mobile)
* **الهدف:** حملة الاختبار الشاملة النهائية وإثبات الجاهزية الإنتاجية على السيرفر والويب والموبايل.
* **النطاق:**
  * تشغيل فعلي لجميع **السيناريوهات الـ11 (PART 29)** End-to-End على **الويب والموبايل معاً**.
  * اختبار **Multi-Tenant Isolation Penetration Suite (Scenario 10)** على SQL Server RLS والملفات وSignalR وAI Webhooks وMobile Storage/Cache، **بما في ذلك اختبارات اختراق شاملة لمنع تسرب وحدات `VIP` وأعداد `Summary Only` عبر الـAPI والبحث والـAI Agent وروابط `WhatsApp Broadcaster`، واختبار `Preview/Rollback` وتنقية Formula Injection لـ`Smart AI Price Sheet Import`**.
  * تدقيق **OWASP ASVS + OWASP API Top 10 + OWASP MASVS (Mobile Security)**.
  * اختبارات الأداء والحمل (**k6**) على API والبحث والجداول الضخمة وSignalR وFile Uploads.
  * اختبارات Accessibility (**axe-core** + Keyboard + Screen Reader) والتجاوب الكامل RTL/LTR على Desktop/Tablet/Mobile.
* **المخرجات:** `docs/16-test-reports.md`، `docs/17-security-assessment.md`، `docs/18-performance-reports.md`.
* **معيار القبول:** 0 ثغرات حرجة/عالية، 0 أخطاء حرجة، 0 خروقات عزل، ونجاح السيناريوهات الـ11.
* **درجة التعقيد:** Very High.

---

### PHASE 18 — Production Deployment, Mobile Store Pipeline & Final Handover
* **الهدف:** النشر الإنتاجي الكامل (Backend + Web + Mobile Stores) وتفعيل النسخ الاحتياطي والمراقبة وتسليم كافة المخرجات الـ25+ محدثة.
* **النطاق:**
  * بيئات `Development / Testing / Staging / Production`، Docker Production Images، CI/CD عبر GitHub Actions، Secrets Management، SQL Server Automated Safe Migrations، Backup/Restore & Rollback Drill فعلي، Monitoring & Alerting.
  * إعداد **Expo EAS Build & Submit Pipeline** لبناء وتوقيع ورفع تطبيق الموبايل إلى **Google Play Console** و**Apple App Store Connect** (OTA updates policy + Deep Linking `assetlinks.json` / `apple-app-site-association`).
  * تسليم وتدقيق جميع أدلة المستخدمين (Admin, Developer, Brokerage, AI Automation, Webhooks, Maintenance, Mobile Release Guide) و**Final System Report**.
* **درجة التعقيد:** High.
* **المنجز الفعلي ✅ (Phase 16 — مكتمل ومختبر 100%):**
  * **Backend (`Platform.Modules.PlatformAdmin` + ترقيات `Marketplace`, `Catalog`, `Identity`, `Chat`, `Crm`, `Notifications`, `Teams`):**
    * إنشاء موديول `Platform.Modules.PlatformAdmin` مستقل بالكامل بـMigration رسمية على SQL Server (`20261221233546_PlatformAdminSchemaAndSeed`) وجداول `[adm].[PlatformAdminRoles]`، `[adm].[PlatformAdminRolePermissions]`، `[adm].[PlatformAnnouncements]`، و`[adm].[PostModerationRecords]` مع بذر تلقائي متكرر آمن (Idempotent) للأدوار الإدارية الـ7 (بما فيها `Campaign Manager` و`Super Admin` المحمي).
    * **حماية الحياد التجاري BR-06 في طبقتي API وSQL Server RLS:** منع مطلق لأي Admin (حتى `Super Admin`) من تعديل عمولات أو أسعار أو صفقات الشركات (`403 Forbidden` + `0` صفوف متأثرة في RLS) ومنع إضافة أي صلاحية تجارية داخل أدوار الإدارة المخصصة (`400 INVALID_PLATFORM_PERMISSION`).
    * **إدارة حملات `Sponsored / Launch Boost` الكاملة:** فحص أهلية صارم (رفض المسودات، المطور المعلّق، ووحدات VIP/Early Access)، إنشاء/تعديل/جدولة/تفعيل/إيقاف/إنهاء، تفعيل وإنهاء أوتوماتيكي بـ`Hangfire` (يزيل الـFeatured Slot ويلغي تثبيت المنشور تلقائياً)، إحصائيات `Impressions / Clicks / CTR` يومية + **تصدير CSV آمن محصّن ضد Formula Injection**، وإعادة استخدام محرك إشعارات `Phase 10` الموحد بحد `Anti-Spam` اليومي الذري (`sp_getapplock`).
    * **الحوكمة والمراقبة الحية (Zero Mock Data):** تحليلات المنصة الحية، مراقبة وإزالة المنشورات المخالفة مع سبب إلزامي، الإعلانات الإدارية للمنصة (مع خيار البث الفوري عبر محرك إشعارات `Phase 10`)، إدارة مسؤولي المنصة والأدوار المخصصة (بمنع تصعيد الصلاحيات وحماية آخر `Super Admin` وطرد الجلسة فوراً عند التعطيل)، مراقبة صحة النظام ومهام `Hangfire` والـ`Outbox`، قائمة **Failed Webhooks DLQ** مع إعادة الإرسال بضغطة واحدة، إعدادات المنصة العامة، وسجل التدقيق الإداري المحمي (`Admin Audit Logs` للقراءة فقط).
  * **Shared Core + Spatial Studio Web (`clients/apps/web/src/admin/`):**
    * ترقية `AdminOverviewPage` بتحليلات المنصة الحية ورسم نبض الـ7 أيام وشارة الحياد التجاري `BR-06` + بناء 4 شاشات مركز قيادة جديدة: `AdminCampaignsPage` (إدارة Launch Boost الكاملة + CSV + Anti-Spam)، `AdminModerationPage` (مراقبة المحتوى والإعلانات الإدارية)، `AdminStaffPage` (المسؤولون وباني الأدوار الإدارية)، و`AdminSystemPage` (صحة النظام، DLQ Replay، الإعدادات، وسجل التدقيق) مع دعم الوضع المضيء والليلي وRTL/LTR وبيانات المعاينة في GitHub Demo.
  * **Mobile Admin Lite (`clients/apps/mobile/src/app/(tabs)/`):**
    * ترقية شاشة `verification.tsx` بمؤشرات المنصة الحية وتنبيهات الـDLQ، وإضافة تبويب `admin-boost.tsx` لمراقبة حملات `Launch Boost` (الظهور/الضغطات/CTR)، الإيقاف الطارئ بضغطة واحدة، إرسال إشعار الإطلاق، ومتابعة صحة النظام وسجل التدقيق من الهاتف.
  * **الاختبارات المُتحقّق منها فعلياً:** `50/50` Unit Tests + `77/77` Integration Tests (بما فيها Scenario 11 الكامل، BR-06، Custom Admin Roles، Moderation، DLQ Replay) + `15/15` Security Tests + `3/3` اختبارات **SQL Server 2022 Docker الحقيقية** (`PlatformAdminSqlServerTests` + `NotificationsRlsTests`) + اختبارات `Web Vitest` و`Mobile Jest/RNTL` و`TypeScript` و`ESLint` و`Production/Demo Builds` و`Expo Android Bundle`.

### FINAL COMMERCIAL STEP (الخطوة التجارية الأخيرة — مؤجلة بقرار صاحب المشروع)
* **الهدف:** إضافة نظام الباقات والاشتراكات والفوترة وحدود استهلاك الـAI (بدون أي نسبة من العمولات العقارية) بعد دراسة صاحب المشروع وفريقه لملفات النظام والاتفاق على نموذج الربح النهائي، **وربط باقة VIP الخاصة بشركات التسويق آلياً بحقل `Companies.IsPlatformVip` وشارة `Verified VIP Badge` وصلاحية `Platform VIP Early Access` الجاهزة مسبقاً في النظام**.
* **المبدأ الهندسي الآن:** أثناء بناء Phases 2–18، نجهّز حقل `IsPlatformVip` وشارة `Verified VIP Badge` وميكانيزم `Platform VIP Early Access` بنظافة كاملة (قابلة للإدارة من `Platform Admin` للاختبار والتجربة)، دون فرض أي بوابة دفع أو قيود اشتراكات جامدة حتى يحدد صاحب المشروع وفريقه الباقات النهائية.

---

## 6. قائمة المخرجات والوثائق الـ25+ (Master Deliverables Tracker)

| # | الوثيقة / المخرج | المسار | مرحلة الإنشاء | الحالة |
| :-: | :--- | :--- | :---: | :---: |
| 1 | Master Project Plan (هذا الملف) | `docs/MASTER_PROJECT_PLAN.md` | Phase 0–1 | ✅ مكتمل (يُحدّث مع كل مرحلة) |
| 2 | Simplified Full System Guide | `docs/SYSTEM_OVERVIEW_SIMPLE_GUIDE.md` | Phase 0–1 | ✅ مكتمل (يُحدّث مع كل مرحلة) |
| 3 | Skills, UI & Tech Selection Report | `docs/00-skills-tech-ui-report.md` *(نسخة Artifact 01)* | Phase 0 | ✅ مكتمل |
| 4 | Business Evaluation & Competitor Research | `docs/01-business-evaluation-and-competitors.md` *(نسخة Artifact 02)* | Phase 1 | ✅ مكتمل |
| 5 | Business Analysis & Core Rules | `docs/03-business-analysis.md` | Phase 2 | ✅ مكتمل |
| 6 | Product Requirements Document (PRD — Web + Mobile) | `docs/04-prd.md` | Phase 2 | ✅ مكتمل |
| 7 | Permissions & RBAC/PBAC Matrix | `docs/05-permissions-matrix.md` | Phase 2 | ✅ مكتمل |
| 8 | Requirements Traceability Matrix (RTM) | `docs/06-rtm.md` | Phase 2 | ✅ مكتمل |
| 9 | System Architecture (Backend + Web + Mobile) | `docs/07-system-architecture.md` | Phase 3 | ✅ مكتمل |
| 10 | SQL Server Database Schema & ERD | `docs/08-sql-server-erd-and-schema.md` | Phase 3 | ✅ مكتمل |
| 11 | API Documentation (OpenAPI v1) | `docs/09-api-documentation.md` | Phase 3 | ✅ مكتمل |
| 12 | AI Automation Integration & Webhook Contracts | `docs/10-ai-webhook-contracts.md` | Phase 3 / 12 | ✅ مكتمل (العقود التعاقدية جاهزة لفريق AI) |
| 13 | Security & Multi-Tenancy Architecture | `docs/11-security-and-multitenancy.md` | Phase 3 | ✅ مكتمل |
| 14 | UI/UX Design (Web + Mobile) | يُسلّم جاهزاً من صاحب المشروع | Phase 4 | ✅ مُستلم ومنفَّذ |
| 15 | Full Source Code (Backend + Web + Mobile + Shared) | `backend/`, `clients/`, `infra/` | Phases 5–16 | ✅ مكتمل (Phases 5–16) |
| 16 | Environment Configuration Guide | `docs/13-environment-setup-guide.md` | Phase 5 | ✅ مكتمل |
| 17 | SQL Server Database Migration Guide | `docs/14-database-migration-guide.md` | Phase 5 | ✅ مكتمل |
| 18 | Master Test Plan (Backend + Web + Mobile) | `docs/15-master-test-plan.md` | Phase 5 | ✅ مكتمل |
| 19 | Test Reports (Per-Phase & Scenarios 1–11) | `docs/16-test-reports.md` | Phases 5–17 | ⏳ قادم |
| 20 | Security Assessment Report (OWASP ASVS/API/MASVS) | `docs/17-security-assessment.md` | Phase 17 | ⏳ قادم |
| 21 | Performance & Load Test Reports (k6) | `docs/18-performance-reports.md` | Phase 17 | ⏳ قادم |
| 22 | Deployment & Mobile Store Release Guide | `docs/19-deployment-and-mobile-release-guide.md` | Phase 18 | ⏳ قادم |
| 23 | Platform Admin Manual | `docs/20-admin-manual.md` | Phase 16 / 18 | ⏳ قادم |
| 24 | Developer Company User Guide (Web + Mobile) | `docs/21-developer-user-guide.md` | Phase 15 / 18 | ⏳ قادم |
| 25 | Brokerage Company User Guide (Web + Mobile) | `docs/22-brokerage-user-guide.md` | Phase 15 / 18 | ⏳ قادم |
| 26 | Maintenance & Troubleshooting Guide | `docs/23-maintenance-and-troubleshooting.md` | Phase 18 | ⏳ قادم |
| 27 | Final System Report | `docs/24-final-system-report.md` | Phase 18 | ⏳ قادم |

---

## 7. لوحة متابعة التقدم الحيّة (Live Progress Tracker)

| المرحلة | الحالة | نسبة الإنجاز |
| :--- | :---: | :---: |
| Phase 0 — Audit, Skills & Tech Selection | ✅ Completed & Approved | 100% |
| Phase 1 — Business Research & Evaluation | ✅ Completed & Approved | 100% |
| Phase 2 — Requirements Engineering (BA, PRD, Permissions, RTM) | ✅ Completed & Approved | 100% |
| Phase 3 — System Architecture, SQL Server ERD & API/AI Contracts | ✅ Completed & Approved | 100% |
| Phase 4 — UI/UX Design (Web + Mobile) | ✅ منفَّذ ككود (شاشات المراحل 8–16 معاينة) | 100% |
| Phase 5 — Foundation & Docker Stack (`SQL Server 2022 + Redis 7 + RustFS S3`) | ✅ Completed & Verified on Docker | 100% |
| Phase 6 — Identity & Verification (`Auth, MFA, KYC, GOEIC, S3`) | ✅ Backend + Web + Mobile | 100% |
| Phase 7 — Teams & Permissions (`RBAC + Permission Builder`) | ✅ Backend + Web + Mobile | 100% |
| Phase 8 — Developer Workspace (`Part 1 + Part 2 Complete`) | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 9 — Global Marketplace, Communities & Launch Boost Slots | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 10 — Following, Real-Time SignalR & Unified Push Notifications | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 11 — Brokerage Office & Personal Broker Workspace (`DataScope`) | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 12 — Tenant-Isolated AI Chat, HMAC Webhooks & Human Takeover | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 13 — CRM Leads (CIL Receipt), 11-Stage Deals & Business Pipeline | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 14 — Commission Management Engine (Developer Sovereignty 0% Cut) | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 15 — Knowledge Center (AI Gateway) & Live Enterprise Reports | ✅ Backend + Web + Mobile + RLS | 100% |
| Phase 16 — Full Platform Admin Control Center & Sponsored Launch Boost | ✅ Backend + Web + Mobile Lite + SQL Server 2022 RLS | 100% |
| Phases 17–18 | ⬜ Next: Phase 17 Full Hardening, OWASP & k6 Load Testing | 0% |
| **الإجمالي الكلي للمشروع (17 / 19 مرحلة مكتملة بالكامل)** | **جاهز للانتقال إلى Phase 17 (الاختبارات الشاملة والتأمين والأداء)** | **89.5%** |
