# تصميم قاعدة البيانات ومخطط العلاقات وعزل البيانات (Phase 3 — SQL Server ERD, Schema & RLS)
# Microsoft SQL Server (2022 / 2025 / Azure SQL) + Entity Framework Core 10

> **معرّف الوثيقة:** `DOC-08` | **المرحلة:** `Phase 3 — System Architecture & Database Design`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **القواعد القياسية المعتمدة على مستوى قاعدة البيانات بالكامل:**
> * **المفاتيح الأساسية (`PK`):** `UNIQUEIDENTIFIER` تُولّد بنمط **GUID v7** (Sequential في `.NET 10` عبر `Guid.CreateVersion7()`) لتفادي تشتت الفهارس العنقودية (`Clustered Index Fragmentation`) وتسهيل الـDistributed Idempotency. (و`BIGINT IDENTITY` لجداول التدقيق والسجلات عالية الحجم `AuditLogs` / `ActivityLogs`).
> * **النصوص العربية والإنجليزية:** `NVARCHAR(...)` حصراً بـCollation داعم لـUTF-8/Arabic (`Arabic_100_CI_AI_SC_UTF8` أو `SQL_Latin1_General_CP1_CI_AS` مع `NVARCHAR` + `Arabic Word Breaker` في Full-Text Search).
> * **الأرقام المالية:** **`DECIMAL(18,2)` حصراً** للأسعار والمقدمات والأقساط والصفقات والعمولات (ممنوع `FLOAT` أو `REAL` نهائياً!).
> * **التواريخ والأوقات:** **`DATETIME2(3)` بتوقيت `UTC`** في كل الجداول.
> * **الحذف والاحتفاظ (`Soft Delete & No Cascade`):** ممنوع `ON DELETE CASCADE` على كيانات الأعمال والتدقيق (`ON DELETE NO ACTION`)؛ نستخدم `IsDeleted BIT NOT NULL DEFAULT 0`, `DeletedAtUtc`, `DeletedByUserId` مع **Filtered Unique Indexes (`WHERE IsDeleted = 0`)**.
> * **التزامن (`Concurrency`):** عمود **`RowVersion ROWVERSION NOT NULL`** على الكيانات الحساسة (`Units`, `Leads`, `Deals`, `CommissionRecords`, `Conversations`, `SponsoredCampaigns`).

---

## 1. مخططات العلاقات (Entity Relationship Diagrams — ERD)

### 1.1 مخطط الهوية، الشركات، التوثيق، الفريق والصلاحيات (`Identity & Teams`)

```mermaid
erDiagram
    Companies ||--o{ CompanyVerificationDocuments : submits
    VerificationDocumentRequirements ||--o{ CompanyVerificationDocuments : defines
    Companies ||--o{ CompanyMemberships : employs
    Users ||--o{ CompanyMemberships : belongs_to
    Users ||--o{ UserDevices : uses
    Users ||--o{ RefreshTokens : holds
    Users ||--o{ LoginActivities : records
    Companies ||--o{ Invitations : sends
    Companies ||--o{ Roles : customizes
    Roles ||--o{ RolePermissions : grants
    Permissions ||--o{ RolePermissions : defined_in
    CompanyMemberships ||--o{ MembershipRoles : assigned
    Roles ||--o{ MembershipRoles : maps
    CompanyMemberships ||--o{ UserPermissionOverrides : overrides
    Permissions ||--o{ UserPermissionOverrides : target

    Companies {
        uniqueidentifier Id PK
        nvarchar Name
        nvarchar LegalName
        tinyint CompanyType "1=Developer, 2=Brokerage"
        tinyint Status "1=Pending..5=Suspended"
        nvarchar CommercialRegisterNo
        nvarchar TaxCardNo
        nvarchar GoeicRegistryNo
        bit IsPlatformVip "Default 0 - Managed by Admin/Billing"
        nvarchar CountryCode
        bit IsDeleted
    }
    Users {
        uniqueidentifier Id PK
        nvarchar Email UK
        nvarchar FullName
        nvarchar PasswordHash
        bit IsPlatformUser
        bit MfaEnabled
        nvarchar SecurityStamp
        tinyint Status
        bit IsDeleted
    }
    CompanyMemberships {
        uniqueidentifier Id PK
        uniqueidentifier CompanyId FK
        uniqueidentifier UserId FK
        nvarchar JobTitle
        tinyint DataScope "1=Own, 2=Team, 3=Company"
        uniqueidentifier TeamId FK
        bit IsCompanyOwner
        tinyint Status "1=Active, 2=Deactivated, 3=Deleted"
    }
```

### 1.2 مخطط المشروعات، الوحدات، الاستيراد الذكي، الـVIP المزدوج، والسوق (`Catalog & Marketplace`)

```mermaid
erDiagram
    Companies ||--o{ Projects : owns
    Projects ||--o{ Units : contains
    Projects ||--o{ PaymentPlans : offers
    Units ||--o{ UnitMedia : attaches
    Units ||--o{ UnitOffers : runs
    Units ||--o{ UnitPriceHistory : tracks_price
    Units ||--o{ UnitStatusHistory : tracks_status
    Projects ||--o{ PriceSheetImportBatches : imports
    PriceSheetImportBatches ||--o{ PriceSheetImportRows : stages
    Companies ||--o{ DeveloperPrivateVipPartners : trusts
    Companies ||--o{ InventoryVisibilityGrants : grants_vip
    Companies ||--o{ Posts : publishes
    Posts ||--o{ PostMedia : includes
    Communities ||--o{ CommunityPosts : hosts
    Posts ||--o{ CommunityPosts : appears_in
    Companies ||--o{ CompanyFollows : followed_by
    Users ||--o{ SavedProjects : saves
    Users ||--o{ SavedUnits : saves

    Projects {
        uniqueidentifier Id PK
        uniqueidentifier DeveloperTenantId FK
        nvarchar Name
        nvarchar ProjectType
        nvarchar City
        nvarchar District
        tinyint Status "1=Draft, 2=Published, 3=Archived"
        tinyint VisibilityMode "1=Public, 2=SummaryOnly, 3=MyVip, 4=EarlyAccess"
        datetime2 EarlyAccessEndsAtUtc
        bit IsDeleted
    }
    Units {
        uniqueidentifier Id PK
        uniqueidentifier DeveloperTenantId FK
        uniqueidentifier ProjectId FK
        nvarchar UnitCode
        nvarchar UnitType
        decimal AreaSqm
        decimal Price "DECIMAL(18,2)"
        nvarchar CurrencyCode
        tinyint AvailabilityStatus "1=Available, 2=Reserved, 3=Sold, 4=Suspended"
        tinyint VisibilityMode "1=Public, 2=SummaryOnly, 3=MyVip, 4=EarlyAccess"
        datetime2 EarlyAccessEndsAtUtc
        nvarchar Phase
        nvarchar Building
        nvarchar ModelCode "Units of one model share drawings"
        nvarchar FloorPosition
        bit FacesStreet
        nvarchar Facing
        decimal OutdoorAreaSqm "DECIMAL(10,2)"
        decimal MaintenanceDeposit "DECIMAL(18,2)"
        decimal DeliveryPayment "DECIMAL(18,2)"
        tinyint PaymentFrequency "1=Monthly, 2=Quarterly, NULL=Monthly"
        rowversion RowVersion "Optimistic Concurrency"
        bit IsDeleted
    }
    PriceSheetImportBatches {
        uniqueidentifier Id PK
        uniqueidentifier DeveloperTenantId FK
        uniqueidentifier ProjectId FK
        nvarchar SourceFileKey
        tinyint Status "1=Parsing, 2=PreviewReady, 3=Committed, 4=Failed, 5=Cancelled"
        int NewCount
        int PriceChangedCount
        int ConflictCount
    }
```

### 1.3 مخطط العملاء (`CIL`)، الصفقات، العمولات، المحادثات/AI، الإشعارات والإعلانات (`CRM, Commissions, Chat & Admin`)

```mermaid
erDiagram
    Leads ||--o{ LeadNotes : has
    Leads ||--o{ LeadHistory : logs
    Leads ||--o| Deals : converts_to
    Deals ||--o{ DealNotes : has
    Deals ||--o{ DealHistory : logs
    Deals ||--o{ DealDocuments : attaches
    Deals ||--o{ CommissionRecords : generates
    CommissionPlans ||--o{ CommissionRules : contains
    CommissionRules ||--o{ CommissionRecords : applies_to
    CommissionRecords ||--o{ CommissionPayments : settles
    Conversations ||--o{ ConversationParticipants : includes
    Conversations ||--o{ Messages : contains
    Messages ||--o{ MessageAttachments : attaches
    Companies ||--o| AiAgentConfigurations : configures
    AiAgentConfigurations ||--o{ WebhookEvents : triggers
    WebhookEvents ||--o{ WebhookDeliveries : attempts
    Companies ||--o{ KnowledgeDocuments : stores
    Companies ||--o{ SponsoredCampaigns : promotes
    SponsoredCampaigns ||--o{ SponsoredCampaignDailyStats : measures
    Users ||--o{ Notifications : receives
    Users ||--o{ NotificationPreferences : configures

    Leads {
        uniqueidentifier Id PK
        nvarchar ReferenceCode UK
        uniqueidentifier DeveloperTenantId FK
        uniqueidentifier BrokerageTenantId FK
        uniqueidentifier BrokerUserId FK
        uniqueidentifier ProjectId FK
        uniqueidentifier UnitId FK
        datetime2 SubmittedAtUtc "Immutable CIL Timestamp"
        tinyint Status "1=Pending..5=Converted"
        uniqueidentifier AssignedDevUserId FK
        rowversion RowVersion
    }
    Deals {
        uniqueidentifier Id PK
        nvarchar DealReference UK
        uniqueidentifier LeadId FK
        uniqueidentifier DeveloperTenantId FK
        uniqueidentifier BrokerageTenantId FK
        uniqueidentifier UnitId FK
        decimal DealValue "DECIMAL(18,2)"
        tinyint Status "1=NewLead..11=Rejected"
        rowversion RowVersion
    }
    Conversations {
        uniqueidentifier Id PK
        uniqueidentifier DeveloperTenantId FK
        uniqueidentifier BrokerageTenantId FK
        uniqueidentifier BrokerUserId FK
        tinyint State "1=AI_Active, 2=WaitingHuman, 3=Human_Active, 4=Closed, 5=Archived"
        uniqueidentifier ActiveHumanEmployeeId FK
        datetime2 TakeoverStartedAtUtc
        datetime2 TakeoverEndedAtUtc
        rowversion RowVersion
    }
    SponsoredCampaigns {
        uniqueidentifier Id PK
        uniqueidentifier DeveloperTenantId FK
        tinyint TargetType "1=Project, 2=Offer"
        uniqueidentifier TargetId
        uniqueidentifier PinnedPostId FK
        nvarchar BadgeLabel
        datetime2 StartsAtUtc
        datetime2 EndsAtUtc
        tinyint Status "1=Scheduled, 2=Active, 3=Paused, 4=Completed, 5=Cancelled"
        bit SendPushNotification
    }
```

---

## 2. الكتالوج الكامل للجداول والعلاقات والفهارس (52 كياناً في SQL Server)

| الموديول | الجداول (`Schema.Table`) | الملكية (`Tenant Owner`) | الفهارس المركبة والقيود الجوهرية |
| :--- | :--- | :--- | :--- |
| **`Identity`** | `idn.Companies`, `idn.VerificationDocumentRequirements`, `idn.CompanyVerificationDocuments`, `idn.Users`, `idn.UserDevices`, `idn.RefreshTokens`, `idn.LoginActivities` | `CompanyId` (أو `Platform`) | `UQ_Companies_CommercialReg_Country (WHERE IsDeleted=0)`, `IX_Companies_Type_Status_IsVip`, `UQ_Users_NormalizedEmail (WHERE IsDeleted=0)`, `IX_RefreshTokens_TokenHash`, `IX_UserDevices_UserId_DeviceId` |
| **`Teams`** | `tms.Teams`, `tms.CompanyMemberships`, `tms.Invitations`, `tms.Roles`, `tms.Permissions`, `tms.RolePermissions`, `tms.MembershipRoles`, `tms.UserPermissionOverrides` | `TenantId` (`CompanyId`) | `UQ_Memberships_Company_User (WHERE IsDeleted=0)`, `IX_Invitations_TenantId_TokenHash`, `UQ_Roles_TenantId_Name (WHERE IsDeleted=0)`, `UQ_RolePerms_RoleId_PermId` |
| **`Catalog`** | `cat.Projects`, `cat.ProjectMedia`, `cat.ProjectDocuments`, `cat.PaymentPlans`, `cat.Units`, `cat.UnitMedia`, `cat.UnitDocuments`, `cat.UnitOffers`, `cat.UnitPriceHistory`, `cat.UnitStatusHistory`, `cat.Posts`, `cat.PostMedia`, `cat.PriceSheetImportBatches`, `cat.PriceSheetImportRows`, `cat.DeveloperPrivateVipPartners`, `cat.InventoryVisibilityGrants` | `DeveloperTenantId` | `UQ_Units_Tenant_Project_Code (WHERE IsDeleted=0)`, **`IX_Units_Search_Covering (DeveloperTenantId, AvailabilityStatus, VisibilityMode, Price, AreaSqm, Bedrooms)`**, `IX_Units_EarlyAccess (VisibilityMode, EarlyAccessEndsAtUtc) WHERE VisibilityMode=4`, `UQ_DevPrivateVip (DeveloperTenantId, BrokerageTenantId)`, `IX_VisGrants_Brokerage (BrokerageTenantId, TargetType, TargetId)`, **`Full-Text Index`** على `Projects(Name, Description, City, District)` و`Units(UnitCode, UnitType, View, Description)` |
| **`Marketplace`** | `mkt.Communities`, `mkt.CommunityPosts`, `mkt.CompanyFollows`, `mkt.SavedProjects`, `mkt.SavedUnits` | مشترك معتمد / `FollowerUserId` | `UQ_Communities_Slug`, `IX_CommunityPosts_Community_Pinned_PublishedAt`, `UQ_CompanyFollows_User_Developer`, `UQ_SavedUnits_User_Unit` |
| **`Notifications`** | `ntf.Notifications`, `ntf.NotificationPreferences`, `ntf.PushDeviceTokens`, `ntf.LaunchBoostDispatchLogs` | `RecipientUserId` + `TenantId` | `IX_Notifications_User_IsRead_CreatedAt DESC`, `UQ_NotifPrefs_User_EventType`, `UQ_PushTokens_Token`, **`IX_LaunchBoostDispatch_DateUtc (DispatchDateUtc)`** لفرض `Anti-Spam Daily Limit` ذرياً! |
| **`Chat & AI`** | `cht.Conversations`, `cht.ConversationParticipants`, `cht.Messages`, `cht.MessageAttachments`, `cht.AiAgentConfigurations`, `cht.WebhookEvents`, `cht.WebhookDeliveries` | ثنائي (`DeveloperTenantId` + `BrokerageTenantId`) | `IX_Conversations_Dev_State_LastMsgAt`, `IX_Conversations_Brok_Broker_LastMsgAt`, `IX_Messages_ConvId_CreatedAt DESC`, **`UQ_WebhookEvents_IdempotencyKey`**, `IX_WebhookDeliveries_Status_NextRetryAt` |
| **`CRM`** | `crm.Leads`, `crm.LeadNotes`, `crm.LeadHistory`, `crm.Deals`, `crm.DealNotes`, `crm.DealHistory`, `crm.DealDocuments` | ثنائي (`DeveloperTenantId` + `BrokerageTenantId`) | `UQ_Leads_ReferenceCode`, `IX_Leads_Dev_Status_SubmittedAt`, `IX_Leads_Brok_Broker_Status`, `IX_LeadNotes_LeadId_IsInternal`, `UQ_Deals_Reference`, `IX_Deals_Dev_Status`, `IX_Deals_Brok_Broker_Status` |
| **`Commissions`** | `com.CommissionPlans`, `com.CommissionRules`, `com.CommissionRecords`, `com.CommissionPayments`, `com.CommissionHistory` | `DeveloperTenantId` (عرض مصرح لـ`BrokerageTenantId`) | `IX_CommPlans_Dev_Project`, `IX_CommRecords_Dev_Status`, `IX_CommRecords_DealId`, `IX_CommPayments_RecordId_PaidAt`, `CHECK (Amount >= 0)` |
| **`Knowledge & Admin`** | `knw.KnowledgeDocuments`, `adm.SponsoredCampaigns`, `adm.SponsoredCampaignDailyStats`, `adm.PlatformSettings`, `aud.ActivityLogs`, `aud.AuditLogs`, `core.OutboxMessages`, `core.TenantSettings` *(نستخدم Schema `core` لأن `sys` محجوز رسمياً لـ SQL Server Catalog Views)* | `TenantId` / `Platform` | `IX_Knowledge_Dev_Visibility_Category`, `IX_Campaigns_Status_Starts_Ends`, `UQ_CampaignDailyStats (CampaignId, StatDateUtc)`, `IX_AuditLogs_Tenant_Timestamp DESC`, `IX_Outbox_ProcessedAt_CreatedAt` |
| **`Support`** | `adm.SupportTickets`, `adm.SupportMessages` | `TenantId` (الشركة صاحبة التذكرة) | سياسة RLS: الشركة بتشوف تذاكرها بس، وفريق المنصة بيشوف الكل. وعمود `BrokerRating` (1 لـ5) اتضاف في `cht.Conversations` لتقييم البروكر |

> **ملاحظة حول `InternalNotes` في `crm.LeadNotes` و`crm.DealNotes`:** يوجد عمود إلزامي `IsInternal BIT NOT NULL DEFAULT 0`. لا يقتصر العزل على الـDTO فقط، بل **تمنع سياسة SQL Server RLS** قراءة أي صف فيه `IsInternal = 1` عندما يكون `SESSION_CONTEXT('CompanyType') = 2 (Brokerage)`! (حماية مزدوجة من الدرجة العسكرية!).

---

### جداول خطة التحكم (المستند 20)

| الجدول | الغرض | العزل |
| :--- | :--- | :--- |
| `crm.ClientProtections`، `crm.ClientRules` | حماية العميل ومهلة الرد. فهرس فريد يمنع حجز نفس التليفون مرتين على نفس المشروع | RLS |
| `crm.LeadFollowUps`، `crm.UnitHolds` | التذكيرات وطلبات حجز الوحدات | RLS |
| `crm.SalesTargets` | هدف شهري لموظف أو شركة تسويق | RLS لشركة واحدة |
| `com.CommissionObjections` | اعتراض ورد. اعتراض واحد مفتوح لكل عمولة | RLS للطرفين |
| `cat.DrawingPages` | صفحات الـ PDF بتاع المشروع: الصورة، حالة القراءة، ونتيجة فريق الـ AI (`ResultJson`). الربط بالوحدات بيتحسب وقت العرض | RLS: المطور، والبروكر المسموح له بالمشروع يقرا بس |
| `cat.PriceRules`، `cat.PriceApprovals` | حد الخصم وطلبات الموافقة. طلب واحد منتظر لكل وحدة | RLS للمطور |
| `adm.CompanyNotes` | ملاحظات فريق المنصة | للمنصة بس |

## 3. تصميم سياسات `SQL Server Row-Level Security (RLS)` وإدارة `SESSION_CONTEXT`

### 3.1 متغيرات الجلسة المحقونة تلقائياً عبر `TenantSessionContextInterceptor`
في كل مرة يفتح فيها `EF Core 10` اتصالاً من الـPool (`ConnectionOpenedAsync`), يُنفذ فوراً:
```sql
EXEC sys.sp_set_session_context @key = N'TenantId',      @value = @tenantId,      @read_only = 0;
EXEC sys.sp_set_session_context @key = N'CompanyType',   @value = @companyType,   @read_only = 0; -- 0=Platform, 1=Developer, 2=Brokerage
EXEC sys.sp_set_session_context @key = N'IsPlatformVip', @value = @isPlatformVip, @read_only = 0; -- 0 or 1
EXEC sys.sp_set_session_context @key = N'IsSystemBypass',@value = @isBypass,      @read_only = 0; -- 1 فقط للـBackground Jobs/Platform Auth
```
* **قاعدة أمان Connection Pooling:** لا نعتمد أبداً على بقاء قيم قديمة؛ كل Request يعيد تعيين المفاتيح الأربعة صراحةً (أو يصفرها إلى `NULL`/`0` عند الطلبات العامة كصفحة `Public Teaser`) قبل تنفيذ أي استعلام، وتُختبر هذه الآلية باختبار pool-reuse مخصص في `Platform.SecurityTests`.

### 3.2 دوال `SCHEMABINDING` والسياسات الأمنية الأساسية

1. **سياسة الجداول الخاصة بمستأجر واحد (`Projects Drafts`, `Teams`, `Commissions Plans`, `ImportBatches`, `AiAgentConfigurations`):**
```sql
CREATE FUNCTION sec.fn_SingleTenantPredicate(@TenantId UNIQUEIDENTIFIER)
RETURNS TABLE WITH SCHEMABINDING
AS RETURN SELECT 1 AS fn_result
WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
   OR @TenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER);
```

2. **سياسة الكيانات الثنائية (`Leads`, `Deals`, `Conversations`) مع حجب `InternalNotes`:**
```sql
CREATE FUNCTION sec.fn_BilateralTenantPredicate(
    @DeveloperTenantId UNIQUEIDENTIFIER,
    @BrokerageTenantId UNIQUEIDENTIFIER)
RETURNS TABLE WITH SCHEMABINDING
AS RETURN SELECT 1 AS fn_result
WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
   OR @DeveloperTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)
   OR @BrokerageTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER);

CREATE FUNCTION sec.fn_NoteVisibilityPredicate(
    @DeveloperTenantId UNIQUEIDENTIFIER,
    @BrokerageTenantId UNIQUEIDENTIFIER,
    @IsInternal BIT)
RETURNS TABLE WITH SCHEMABINDING
AS RETURN SELECT 1 AS fn_result
WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
   OR @DeveloperTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)
   OR (@BrokerageTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER) AND @IsInternal = 0);
```

3. **سياسة خصوصية المخزون المزدوج (`Dual VIP Catalog RLS Predicate` على `cat.Units`):**
```sql
CREATE FUNCTION sec.fn_UnitCatalogVisibilityPredicate(
    @DeveloperTenantId UNIQUEIDENTIFIER,
    @UnitId UNIQUEIDENTIFIER,
    @ProjectId UNIQUEIDENTIFIER,
    @IsPublished BIT,
    @VisibilityMode TINYINT,
    @EarlyAccessEndsAtUtc DATETIME2(3))
RETURNS TABLE WITH SCHEMABINDING
AS RETURN SELECT 1 AS fn_result
WHERE CAST(SESSION_CONTEXT(N'IsSystemBypass') AS BIT) = 1
   OR @DeveloperTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)
   OR (
        TRY_CAST(SESSION_CONTEXT(N'CompanyType') AS TINYINT) = 2 -- Verified Brokerage
        AND @IsPublished = 1
        AND (
            @VisibilityMode IN (1, 2) -- 1=Public, 2=SummaryOnly (DTO strips codes & exact count!)
            OR (
                @VisibilityMode = 3 -- 3=MyVipPartnersOnly
                AND (
                    EXISTS (
                        SELECT 1 FROM cat.DeveloperPrivateVipPartners p
                        WHERE p.DeveloperTenantId = @DeveloperTenantId
                          AND p.BrokerageTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)
                          AND p.IsActive = 1
                    )
                    OR EXISTS (
                        SELECT 1 FROM cat.InventoryVisibilityGrants g
                        WHERE g.DeveloperTenantId = @DeveloperTenantId
                          AND g.BrokerageTenantId = TRY_CAST(SESSION_CONTEXT(N'TenantId') AS UNIQUEIDENTIFIER)
                          AND g.IsActive = 1
                          AND ((g.TargetType = 2 AND g.TargetId = @UnitId) OR (g.TargetType = 1 AND g.TargetId = @ProjectId))
                    )
                )
            )
            OR (
                @VisibilityMode = 4 -- 4=PlatformVipEarlyAccess
                AND (
                    TRY_CAST(SESSION_CONTEXT(N'IsPlatformVip') AS BIT) = 1
                    OR (@EarlyAccessEndsAtUtc IS NOT NULL AND @EarlyAccessEndsAtUtc <= SYSUTCDATETIME())
                )
            )
        )
   );
```

---

## 4. سياسة الحذف والاحتفاظ وحماية `AuditLogs` (Retention & Immutability Policy)

| فئة البيانات | استراتيجية الحذف | مدة الاحتفاظ (Retention) | الحماية المطبقة |
| :--- | :--- | :--- | :--- |
| **`AuditLogs` & `AdminAuditLogs`** | **ممنوع الحذف أو التعديل نهائياً (`Append-Only`)** | 7 سنوات على الأقل (أرشفة باردة بعد سنتين) | سحب صلاحيات `UPDATE` و`DELETE` على مستوى SQL Server Login الخاص بالتطبيق (`DENY UPDATE, DELETE ON aud.AuditLogs TO app_user`) |
| **السجلات المالية والتجارية (`Leads`, `Deals`, `Commissions`, `Price/StatusHistory`)** | Soft Delete (`IsDeleted = 1`) فقط؛ ممنوع Hard Delete | 7 سنوات امتثالاً لقوانين الضرائب والمراجعة | روابط `NO ACTION` + توثيق كل تغيير في `AuditLogs` |
| **حسابات الموظفين المحذوفين (`Users` / `Memberships`)** | Soft Delete + إلغاء فوري للجلسات والتوكنز + إخفاء بيانات دخول | بقاء معرّف واسم الموظف للربط التاريخي بالعمليات والـAudit | لا يمسح أي Lead/Deal/Message/Audit قديم |
| **المحتوى المؤقت (`PriceSheetImportRows`, `OutboxMessages`, `Expired RefreshTokens`)** | تنظيف دوري عبر `Hangfire` بعد 30–90 يوماً | 30–90 يوماً | لا يؤثر على سجلات `AuditLogs` أو `UnitPriceHistory` |
| **ملفات Object Storage (مستندات التحقق والمرفقات)** | حذف منطقي ثم Lifecycle Policy مع عزل المسار `tenants/{tenantId}/...` | حسب نوع المستند (مستندات التحقق تُحفظ طوال عمر الشركة + 5 سنوات) | Private Bucket + Presigned URLs (10 دقائق) + تشفير SSE |
