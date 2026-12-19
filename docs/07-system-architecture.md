# وثيقة المعمارية الشاملة للنظام (Phase 3 — System Architecture Document)
# منصة التعاون والتواصل وإدارة الأعمال العقارية (`.NET 10 LTS` + `SQL Server` + `Web & Mobile Monorepo`)

> **معرّف الوثيقة:** `DOC-07` | **المرحلة:** `Phase 3 — System Architecture & Database Design`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **النمط المعماري المعتمد:** **Modular Monolith** (Backend `.NET 10 LTS`) + **Shared TypeScript Monorepo** (`Web React 19` + `Mobile React Native / Expo`) + **Dual-Layer Multi-Tenant SQL Server RLS**.

---

## 1. المعمارية عالية المستوى (High-Level Architecture)

```mermaid
flowchart TB
    subgraph Clients["طبقة العملاء (Shared TypeScript Monorepo)"]
        Web["💻 Web SPA\nReact 19 + Vite + Tailwind v4\nshadcn/ui (Base UI)"]
        Mobile["📱 Native Mobile App (iOS & Android)\nReact Native + Expo SDK 55+\nNativeWind v4 + SecureStore"]
        Shared["📦 Shared Packages\nshared-types | shared-schemas | shared-api\nshared-i18n (RTL/LTR) | shared-tokens"]
        Web --- Shared
        Mobile --- Shared
    end

    subgraph Edge["بوابة الحماية والتوزيع (Edge & Gateway)"]
        CDN["🌐 CDN + WAF + TLS 1.3\nRate Limiting & Static Assets"]
        DeepLink["🔗 Universal / App Links\n(WhatsApp Broadcaster + Push Deep Links)"]
    end

    subgraph Backend["خادم التطبيق الموحد (ASP.NET Core .NET 10 LTS — Modular Monolith)"]
        API["⚙️ REST API v1 + OpenAPI\nDual Auth | Tenant Resolver | PBAC Policy | ProblemDetails"]
        Hub["⚡ ASP.NET Core SignalR Hubs\n(Live Chat, Typing, Human Takeover, Live Alerts)"]
        Workers["⏱️ Hangfire.SqlServer + Outbox Processor\n(Early Access Auto-Public, Launch Boost Expire,\nWebhook Retries/DLQ, Push Fan-out)"]
        Modules["🧩 10 Isolated Application Modules\nIdentity | Teams | Catalog | Marketplace | Crm\nCommissions | Chat | Knowledge | Notifications | Admin"]
        API --> Modules
        Hub --> Modules
        Workers --> Modules
    end

    subgraph Data["طبقة البيانات والتخزين (Data & Infrastructure)"]
        SQL[("🔐 Microsoft SQL Server 2022/2025 / Azure SQL\nEF Core 10 + SQL Server RLS (SESSION_CONTEXT)\nROWVERSION + Full-Text Search + Hangfire + Outbox")]
        Redis[("⚡ Redis\nSignalR Backplane | Session Revocation\nDistributed Rate Limit | Public Marketplace Cache")]
        Storage["📁 S3-Compatible Object Storage (Cloudflare R2 / S3 / MinIO)\nTenant-Prefixed Private Buckets + Presigned URLs"]
    end

    subgraph External["الخدمات الخارجية والتكاملات"]
        AI["🤖 فريق AI Automation\nTenant-Isolated AI Agents + AI Excel Parser\n(HMAC-SHA256 Signed Webhooks + Authorized Read APIs)"]
        Push["🔔 FCM (Android) / APNs (iOS) / Expo Push\n+ SMTP / Email Service"]
        Obs["📊 Observability\nSerilog + OpenTelemetry + Sentry"]
    end

    Web --> CDN --> API
    Mobile --> CDN
    Mobile --> DeepLink --> API
    Web <--> Hub
    Mobile <--> Hub
    Modules --> SQL
    Modules --> Redis
    Modules --> Storage
    Workers <-->|"HMAC Webhooks + Idempotency"| AI
    API <-->|"Authorized AI Gateway APIs"| AI
    Workers --> Push
    Backend --> Obs
```

---

## 2. المعمارية التفصيلية للموديولات واعتمادياتها (Low-Level Modular Monolith Design)

يُبنى الـBackend بنمط **Modular Monolith** حيث يتكون كل موديول من 4 طبقات نظيفة ومبسطة بدون تعقيد زائد:
* `Domain`: الكيانات (`Entities`)، حالات العمل (`State Machines`)، قواعد النطاق، والأحداث (`Domain Events`).
* `Application`: حالات الاستخدام (`Commands / Queries`)، قواعد التحقق (`FluentValidation`)، عقود الموديول (`Contracts/DTOs`)، ومعالجات الأحداث.
* `Infrastructure`: إعدادات `EF Core 10` (`IEntityTypeConfiguration`)، فهارس `SQL Server`، واستدعاءات التخزين/الـWebhooks.
* `Endpoints`: مسارات `ASP.NET Core API v1` (مع ربط صريح بـ`Authorization Policies` و`ApiVersioning`).

### 2.1 مصفوفة الموديولات الـ10 والاعتماديات المسموحة (Zero Circular Dependencies)

| # | الموديول | المسؤولية الحصرية | الجداول التي يملكها (Write Ownership) | الاعتماديات المسموحة (عبر Contracts / Events فقط) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **`Platform.Shared`** | Kernel مشترك: `ITenantContext`, `ICurrentUser`, `Result<T>`, `IAuditWriter`, `IOutboxPublisher`, `IDateTimeProvider` | لا يملك جداول (عقود فقط) | لا يعتمد على أي موديول |
| 2 | **`Identity`** | تسجيل الشركات (`GOEIC`), التوثيق, `Dual Auth`, `MFA`, الجلسات, `Companies.IsPlatformVip` | `Companies`, `VerificationDocumentRequirements`, `CompanyVerificationDocuments`, `Users`, `UserDevices`, `RefreshTokens`, `LoginActivities` | `Platform.Shared` |
| 3 | **`Teams`** | الدعوات, الموظفون, `Roles`, `Permission Builder`, `UserPermissionOverrides`, الحذف الآمن | `CompanyMemberships`, `Invitations`, `Roles`, `Permissions`, `RolePermissions`, `UserPermissionOverrides` | `Identity` (Contracts) |
| 4 | **`Catalog`** | ملف المطور, المشروعات, الوحدات, `ROWVERSION`, التاريخ, `Smart AI Import`, **`Dual VIP`**, العروض, المنشورات, **`WhatsApp Broadcaster`** | `Projects`, `Units`, `UnitMedia`, `UnitPriceHistory`, `UnitStatusHistory`, `UnitOffers`, `Posts`, `PriceSheetImportBatches/Rows`, `DeveloperPrivateVipPartners`, `InventoryVisibilityGrants` | `Identity`, `Teams` (Read Contracts) |
| 5 | **`Marketplace`** | الأدلة, المجتمعات, الـFeed, البحث الفائق, `Summary Only` Projection, المحفوظات, `Featured/Pinned Sponsored`, `Public Teaser` | `Communities`, `CommunityPosts`, `CompanyFollows`, `SavedProjects`, `SavedUnits` + قراءة محكومة بـRLS من `Catalog` و`PlatformAdmin` | `Catalog` (Read Views), `Identity` |
| 6 | **`Notifications`** | **محرك الإشعارات الموحد (`16 نوعاً`):** Outbox, SignalR, FCM/APNs, Preferences, `Dual VIP Push`, و**`SponsoredLaunchBoost` + `Anti-Spam`** | `Notifications`, `NotificationPreferences`, `PushDeviceTokens`, `LaunchBoostDispatchLogs` | يستمع لـDomain Events من كل الموديولات (لا يعيد التدوير!) |
| 7 | **`Chat`** | المحادثات, أنواع الرسائل, المرفقات, `SignalR Live`, بوابة AI Webhooks (`HMAC/Idempotency/DLQ`), و`Human Takeover` | `Conversations`, `ConversationParticipants`, `Messages`, `MessageAttachments`, `AiAgentConfigurations`, `WebhookEvents`, `WebhookDeliveries` | `Identity`, `Catalog` (Visibility Check), `Notifications` (Event) |
| 8 | **`Crm`** | `Leads (CIL)` بالختم الزمني, `Deals`, `InternalNotes` المعزولة, `My Business Pipeline` | `Leads`, `LeadNotes`, `LeadHistory`, `Deals`, `DealNotes`, `DealHistory`, `DealDocuments` | `Catalog` (Reserve Unit Contract), `Identity`, `Notifications` (Event) |
| 9 | **`Commissions`** | خطط وقواعد العمولات, سجلات الاستحقاق, الدفعات, التاريخ (`DECIMAL(18,2)`) | `CommissionPlans`, `CommissionRules`, `CommissionRecords`, `CommissionPayments`, `CommissionHistory` | `Crm` (Deal Read Contract), `Catalog` |
| 10 | **`Knowledge` & `PlatformAdmin`** | `Knowledge Center` + AI Read APIs المعزولة + التقارير + حوكمة المنصة + **`Sponsored / Launch Boost` Campaigns** + مراقبة النظام + **`AuditLogs`** | `KnowledgeDocuments`, `SponsoredCampaigns`, `SponsoredCampaignDailyStats`, `PlatformSettings`, `ActivityLogs`, `AuditLogs`, `OutboxMessages` | يستهلك Read Contracts من الموديولات؛ وممنوع برمجياً من تعديل `Crm`/`Commissions` |

> [!IMPORTANT]
> **قاعدة منع التداخل المعماري:** لا يجوز لأي موديول الكتابة مباشرة في جداول موديول آخر؛ أي تفاعل عرضي (مثل: تحويل Deal إلى `Reserved` -> حجز الوحدة في `Catalog`، أو نشر وحدة -> إطلاق إشعار في `Notifications`) يتم إما عبر **In-Process Application Contract** ضمن نفس المعاملة الذرية (للتكامل الفوري مثل `ROWVERSION`) أو عبر **`OutboxMessages`** للعمليات غير المتزامنة (الإشعارات وAI Webhooks).

---

## 3. مخططات التدفق الحرجة (Critical Communication & Runtime Flows)

### 3.1 تدفق المصادقة المزدوجة وعزل المستأجر على `SQL Server RLS`

```mermaid
sequenceDiagram
    autonumber
    participant Client as Web (Cookie) / Mobile (Bearer JWT)
    participant API as ASP.NET Core Middleware
    participant Redis as Redis Revocation Store
    participant Policy as PBAC Policy Evaluator
    participant EF as EF Core 10 + Interceptor
    participant SQL as SQL Server (RLS Engine)

    Client->>API: HTTP Request (/api/v1/...) + CorrelationId
    API->>API: Verify Signature & Expiry (Cookie+CSRF for Web / JWT for Mobile)
    API->>Redis: Check Session/User SecurityStamp Not Revoked
    alt Revoked or Suspended Company
        Redis-->>API: Revoked
        API-->>Client: 401 Unauthorized (Mobile clears SecureStore & Cache!)
    end
    API->>API: Resolve TenantId, CompanyType, IsPlatformVip from VERIFIED Claims ONLY
    API->>Policy: Evaluate Permission Key + Data Scope (Own/Team/Company)
    alt Missing Permission or Commercial Neutrality Violation
        Policy-->>Client: 403 Forbidden (RFC 9457 ProblemDetails + Audit Alert)
    end
    Policy->>EF: Execute Query/Command (Layer 1: EF Global Query Filter)
    EF->>SQL: ConnectionOpenedAsync -> EXEC sp_set_session_context (TenantId, ActorType, IsPlatformVip)
    SQL->>SQL: Layer 2: Evaluate SCHEMABINDING RLS Predicate (+ SYSUTCDATETIME() for Early Access)
    SQL-->>EF: Strictly Isolated Rows Only
    EF->>SQL: ConnectionClosing / Pool Return -> Safe Overwrite on Next Checkout
    EF-->>Client: 200 OK (Projected DTO — InternalNotes & Summary Counts Stripped!)
```

### 3.2 تدفق التحديث الذكي للأسعار بالذكاء الاصطناعي (`Smart AI Price Sheet Import`)

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Developer (Web / Mobile)
    participant API as Catalog Import API
    participant R2 as Object Storage (Tenant Prefix)
    participant AI as AI Parsing Service (HMAC Webhook)
    participant SQL as SQL Server (Staging + Units)
    participant Outbox as Outbox / Hangfire

    Dev->>API: Upload .xlsx / .csv (ProjectId)
    API->>API: Validate Size/Mime + Strip Excel/CSV Formula Injection
    API->>R2: Store Raw File (tenants/{devId}/imports/{batchId})
    API->>AI: POST /ai/parse-price-sheet (HMAC-SHA256 + Sanitized Headers/Rows)
    AI-->>API: Proposed Column Mapping + Normalized Rows + Warnings
    API->>SQL: Save PriceSheetImportBatch (Status = PreviewReady) + Rows
    Note over SQL: جدول Units لم يُمس إطلاقاً في هذه المرحلة!
    API-->>Dev: Return Preview & Diff (New Units, Old->New Prices, Status Changes, ROWVERSION Conflicts)
    Dev->>API: Review & Click Confirm (BatchId + Resolution Choices)
    API->>SQL: BEGIN ATOMIC TRANSACTION
    SQL->>SQL: Check ROWVERSION + Upsert Units + Insert UnitPriceHistory + UnitStatusHistory + AuditLogs
    alt Any Row Failure or Concurrency Conflict
        SQL-->>API: FULL ROLLBACK (0 Partial Updates!)
        API-->>Dev: 409 Conflict / 422 with Exact Row Error
    else Success
        SQL->>Outbox: Enqueue Batch Price Update Notifications
        SQL-->>API: COMMIT TRANSACTION
        API-->>Dev: 200 OK (Summary + "تجهيز رسالة واتساب للتحديث" CTA)
    end
```

### 3.3 تدفق نظام الـVIP المزدوج والإطلاق المبكر التلقائي (`Dual VIP & Early Access`)

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Developer (Web / Mobile)
    participant API as Catalog API
    participant SQL as SQL Server + RLS
    participant HF as Hangfire.SqlServer
    participant Notif as Unified Notifications (Phase 10)
    participant VipB as Brokerage (IsPlatformVip = true)
    participant StdB as Brokerage (Standard)

    Dev->>API: Publish Unit (Visibility = PlatformVipEarlyAccess, Duration = 48h)
    API->>SQL: Save Unit (EarlyAccessEndsAt = UTC_NOW + 48h)
    API->>HF: Schedule TransitionToPublicJob(UnitId, RunAt = EarlyAccessEndsAt)
    API->>Notif: Publish Event (VipEarlyAccessUnitPublished)
    Notif-->>VipB: ⚡ Priority Push Notification + Deep Link (Immediate!)
    Note over Notif,StdB: المتابعون العاديون لا يصلهم أي إشعار الآن!
    StdB->>SQL: Search / GET UnitId (Before 48h)
    SQL-->>StdB: 404 / Empty (Blocked by RLS: EarlyAccessEndsAt > SYSUTCDATETIME())
    VipB->>SQL: Search / GET UnitId (Before 48h)
    SQL-->>VipB: 200 OK (Unit Visible with Countdown Badge)
    Note over HF: بعد مرور 48 ساعة بالضبط...
    HF->>SQL: Auto-Update VisibilityMode -> Public + Insert System AuditLog
    HF->>Notif: Publish Event (UnitBecamePublic)
    Notif-->>StdB: Standard New Unit Push Notification + Deep Link
    StdB->>SQL: Search / GET UnitId (After 48h)
    SQL-->>StdB: 200 OK (Visible to All Verified Brokerages!)
```

### 3.4 تدفق المحادثات وAI Agent والتدخل البشري (`Chat & Human Takeover`)

```mermaid
sequenceDiagram
    autonumber
    participant Brok as Broker (Web / Mobile)
    participant Hub as SignalR + Chat API
    participant SQL as SQL Server
    participant AI as AI Automation (Tenant Agent)
    participant DevEmp as Developer Employee (Web / Mobile)

    Brok->>Hub: Send Message (Text / Voice Note / PDF)
    Hub->>SQL: Persist Message (Status = Sent, Conversation = AI_Active)
    Hub->>AI: Outbound Webhook (HMAC + IdempotencyKey + Verified BrokerageTenantId & IsPlatformVip)
    AI->>Hub: Optional: GET /ai-gateway/live-inventory?conversationId=... (Dual VIP Enforced!)
    AI->>Hub: Inbound Webhook: ai.message.reply (HMAC + IdempotencyKey)
    Hub->>SQL: Check IdempotencyKey & ConversationState == AI_Active
    Hub-->>Brok: Deliver Message (Sender Identity = "AI Assistant — Company X")
    Hub-->>DevEmp: Live Dashboard Update
    DevEmp->>Hub: Click "Take Over"
    Hub->>SQL: State -> Human_Active, AssignedEmployeeId, TakeoverStartedAt + AuditLog
    Hub->>AI: Outbound Webhook: chat.takeover.started (AI Must Pause!)
    Hub-->>Brok: Banner: "انضم إليك كريم (موظف المبيعات)"
    AI--xHub: Late AI Reply Arrives -> SUPPRESSED (State is Human_Active!)
    DevEmp->>Hub: Send Human Message -> Delivered with Employee Real Name
```

### 3.5 تدفق محرك الإشعارات الموحد وإعلانات `Sponsored / Launch Boost` (إعادة استخدام Phase 10)

```mermaid
flowchart LR
    Sources["مصادر الأحداث (16 نوعاً):\nCatalog | CRM | Chat | Identity\nDual VIP | Launch Boost (Admin)"] --> Outbox[("OutboxMessages\n(SQL Server ACID)")]
    Outbox --> Dispatch["Hangfire Notification Dispatcher\n(محرك Phase 10 الموحد — لا يوجد نظام ثانٍ!)"]
    Dispatch --> Guard{"هل الحدث\nSponsoredLaunchBoost؟"}
    Guard -- "نعم" --> AntiSpam["تحقق ذري في SQL Server:\nLaunchBoostDispatchLogs\n<= DailySponsoredPushLimit (1/يوم)"]
    AntiSpam -- "تجاوز الحد" --> Reject["رفض وحفظ في AdminAuditLogs"]
    AntiSpam -- "مسموح" --> Target["استهداف المنطقة/المجتمع\n+ احترام Preferences"]
    Guard -- "لا" --> Rules["تطبيق قواعد التوجيه:\nPublic / My VIP Partners /\nVIP Early Access Priority"]
    Target --> Channels
    Rules --> Channels
    subgraph Channels["قنوات التوصيل المتوازية"]
        InApp[("In-App Notifications\n+ Unread Counter")]
        Sig["⚡ SignalR (Web Realtime)"]
        FCM["📱 FCM / APNs (Mobile Push\n+ Universal Deep Link)"]
        Email["✉️ Email (للدعوات والتوثيق)"]
    end
```

---

## 4. معمارية بيئات التشغيل والنشر (Deployment Architecture)

| البيئة | الغرض | التكوين التقني |
| :--- | :--- | :--- |
| **`Development` (محلي)** | التطوير اليومي والاختبار السريع | **Docker Compose** (`SQL Server 2022/2025 Developer`, `Redis`, `MinIO`) + `dotnet watch` + `Vite` + `Expo Dev Client` (Android Emulator / Device). |
| **`Testing / CI`** | الفحص الآلي مع كل Pull Request | **GitHub Actions**: `xUnit + Testcontainers.MsSql` + `Vitest` + `Playwright` + `Jest/RNTL` + `tsc/expo export` + `Maestro` (عند توفر Runner). |
| **`Staging`** | مطابقة كاملة للإنتاج + اختبار فريق AI Automation وUAT | حاويات Docker على السحابة + قاعدة `Staging SQL` منفصلة + `Staging R2/Redis` + تطبيق موبايل عبر `Expo EAS Preview Channel` (TestFlight / Internal Testing). |
| **`Production`** | التشغيل التجاري الفعلي | Load Balancer (HTTPS/TLS 1.3 + WAF) -> 2+ Stateless `.NET 10` API Replicas (Auto-Scale) -> Dedicated Hangfire Worker Replica -> **Azure SQL Database / Managed SQL Server** (Automated Daily Backups + Point-in-Time Restore 35 يوماً + Geo-Redundancy) -> Managed Redis (SignalR Backplane) -> **Cloudflare R2 + CDN** -> **Google Play + Apple App Store** (عبر `Expo EAS Build & Submit`). |
