# دليل إدارة قاعدة البيانات والـMigrations وعزل SQL Server RLS (Phase 5 — Database Migration Guide)
# Microsoft SQL Server + Entity Framework Core 10

> **معرّف الوثيقة:** `DOC-14` | **المرحلة:** `Phase 5 — Backend & Infrastructure Foundation`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`

---

## 1. الهيكل المعياري للـSchemas في Microsoft SQL Server

لضمان التنظيم الصارم للموديولات الـ10 (Modular Monolith) وتجنّب أي تصادم مع كائنات SQL Server الداخلية، تعتمد قاعدة البيانات **13 Schema** تُنشأ تلقائياً في أول Migration:

| الـSchema | الغرض | ملاحظات معمارية هامة |
| :--- | :--- | :--- |
| **`sec`** | دوال وسياسات `Row-Level Security (RLS)` | يحتوي على `sec.fn_SingleTenantPredicate` وسياسة `sec.TenantIsolationPolicy` بـ`SCHEMABINDING`. |
| **`core`** | الجداول الأساسية للنظام (`OutboxMessages`, `TenantSettings`) | **تنبيه SQL Server هام:** تم اعتماد `core` بدلاً من `sys` لأن `sys` هو Schema محجوز رسمياً لـSQL Server Catalog Views ولا يسمح بإنشاء جداول مستخدمين بداخله. |
| **`aud`** | سجل التدقيق المحمي (`AuditLogs`) وسجل النشاط (`ActivityLogs`) | جدول `aud.AuditLogs` محمي بـ`INSTEAD OF UPDATE, DELETE` Trigger يرفض أي تعديل برمز خطأ **`50403`**. |
| **`adm`** | إعدادات المنصة (`PlatformSettings`) وحملات `Launch Boost` | إعدادات عالمية مُحمّلة بالـSeed Data (`LaunchBoost.DailySponsoredPushLimit = 1`, `DualVip.DefaultEarlyAccessHours = 48`). |
| **`idn` / `tms` / `cat` / `mkt` / `ntf` / `cht` / `crm` / `com` / `knw`** | Schemas الموديولات الوظيفية من `Phase 6` حتى `Phase 16` | تُضاف جداولها تدريجياً عبر Migrations متسلسلة ومختبرة في كل مرحلة. |

---

## 2. طبقتا العزل الأمني (Defense-in-Depth)

### الطبقة 1 — داخل التطبيق (`EF Core 10 Global Query Filters`)
* يطبّق [PlatformDbContext.cs](../backend/src/Platform.Infrastructure/Persistence/PlatformDbContext.cs) فلاتر تلقائية على جميع الكيانات التي تنفذ:
  * `ISoftDeletable` (`IsDeleted == false`)
  * `ITenantOwned` (`TenantId == CurrentTenantId || IsSystemBypass`)
  * `IBilateralTenantOwned` (`DeveloperTenantId == CurrentTenantId || BrokerageTenantId == CurrentTenantId || IsSystemBypass`)
* يتولى [AuditAndSoftDeleteInterceptor.cs](../backend/src/Platform.Infrastructure/Persistence/Interceptors/AuditAndSoftDeleteInterceptor.cs) تحويل أي `Remove()` إلى Soft Delete تلقائياً وحظر أي تعديل/حذف على `AuditLog`.

### الطبقة 2 — داخل محرك `Microsoft SQL Server` (`Row-Level Security`)
* عند فتح **كل اتصال من الـConnection Pool**، ينفذ [TenantSessionContextInterceptor.cs](../backend/src/Platform.Infrastructure/Persistence/Interceptors/TenantSessionContextInterceptor.cs) فوراً:
  ```sql
  EXEC sys.sp_set_session_context @key = N'TenantId',       @value = @TenantId,       @read_only = 0;
  EXEC sys.sp_set_session_context @key = N'CompanyType',    @value = @CompanyType,    @read_only = 0;
  EXEC sys.sp_set_session_context @key = N'IsPlatformVip',  @value = @IsPlatformVip,  @read_only = 0;
  EXEC sys.sp_set_session_context @key = N'IsSystemBypass', @value = @IsSystemBypass, @read_only = 0;
  ```
* تطبّق سياسة `sec.TenantIsolationPolicy` المعرّفة في [SqlServerRlsScripts.cs](../backend/src/Platform.Infrastructure/Persistence/SqlServerRlsScripts.cs) كلاً من:
  * **`FILTER PREDICATE`**: لمنع قراءة صفوف أي شركة أخرى حتى لو استُخدم `.IgnoreQueryFilters()` أو Raw SQL!
  * **`BLOCK PREDICATE` (`AFTER INSERT`, `BEFORE UPDATE`, `BEFORE DELETE`)**: لمنع إدراج أو تعديل أو حذف صفوف شركة أخرى نهائياً على مستوى محرك قاعدة البيانات!

---

## 3. الـMigrations المعتمدة (`Phase 5 – Phase 7`) وكيفية إضافة Migrations جديدة

### الـMigrations المعتمدة حتى الآن
1. **`Phase 5` (`PlatformDbContext` — `dbo.__EFMigrationsHistory`):**
   * **المعرف:** `20261219000001_InitialFoundationAndRls`
   * **الملفات:** [20261219000001_InitialFoundationAndRls.cs](../backend/src/Platform.Infrastructure/Migrations/20261219000001_InitialFoundationAndRls.cs) | [PlatformDbContextModelSnapshot.cs](../backend/src/Platform.Infrastructure/Migrations/PlatformDbContextModelSnapshot.cs)
2. **`Phase 6` (`IdentityDbContext` — `idn.__EFMigrationsHistory`):**
   * **المعرف:** `20261219000002_IdentitySchemaAndRls` *(ينشئ الجداول الثمانية بمخطط `idn`، ويحمّل مستندات مصر الـ 7 شاملةً `GOEIC_REGISTRY_CERT`، ويفعّل سياسة `sec.IdentityIsolationPolicy` لـ `idn.CompanyVerificationDocuments`)*
   * **الملفات:** [20261219000002_IdentitySchemaAndRls.cs](../backend/src/Modules/Identity/Migrations/20261219000002_IdentitySchemaAndRls.cs) | [IdentityDbContextModelSnapshot.cs](../backend/src/Modules/Identity/Migrations/IdentityDbContextModelSnapshot.cs)
3. **`Phase 7` (`TeamsDbContext` — `tms.__EFMigrationsHistory`):**
   * **المعرف:** `20261219000003_TeamsSchemaAndRls` *(ينشئ الجداول السبعة بمخطط `tms` للفرق والعضويات والدعوات والأدوار والاستثناءات ويفعّل سياسة `sec.TeamsIsolationPolicy` على الجداول السبعة بالكامل)*
   * **الملفات:** [20261219000003_TeamsSchemaAndRls.cs](../backend/src/Modules/Teams/Migrations/20261219000003_TeamsSchemaAndRls.cs) | [TeamsDbContextModelSnapshot.cs](../backend/src/Modules/Teams/Migrations/TeamsDbContextModelSnapshot.cs)
* **ضمان عدم الانحراف (`Zero Model Drift`):** تتحقق الاختبارات التلقائية (`PlatformDbContext`, `IdentityDbContext`, `TeamsDbContext`) داخل `Platform.SecurityTests` في كل Build/CI من تطابق الـSnapshots بنسبة 100%!

### أوامر إنشاء وتطبيق وتوليد سكربتات الـMigrations
```powershell
cd "d:\real state\backend"

# 1) إضافة Migration جديدة بعد تعديل الكيانات
dotnet ef migrations add <MigrationName> `
  --project src/Platform.Infrastructure `
  --startup-project src/Platform.Api `
  --output-dir Migrations

# 2) تطبيق الـMigrations على قاعدة البيانات المحلية
dotnet ef database update `
  --project src/Platform.Infrastructure `
  --startup-project src/Platform.Api

# 3) توليد SQL Script آمن وقابل لإعادة التشغيل (Idempotent) لبيئات Staging / Production
dotnet ef migrations script --idempotent `
  --project src/Platform.Infrastructure `
  --startup-project src/Platform.Api `
  --output "../infra/sql-deploy/migration-idempotent.sql"
```

---

## 4. قواعد السلامة والتراجع (Rollback & Zero-Downtime Rules)

1. **التراجع المنضبط عن سياسات `SCHEMABINDING`:**
   * أي Migration تقوم بإسقاط جدول أو تعديل عمود مشمول بـ`sec.TenantIsolationPolicy` يجب أن تسقط السياسة الأمنية أولاً (عبر `SqlServerRlsScripts.DropFoundationSecurityBatches` في `Down()` أو `ALTER SECURITY POLICY ... DROP PREDICATE`) ثم تعيد تفعيلها مع `STATE = ON, SCHEMABINDING = ON`.
2. **منع التغييرات الكاسرة مباشرة في الإنتاج (`Expand & Contract Pattern`):**
   * عند تعديل عمود في الإنتاج، نضيف العمود الجديد أولاً، ثم نرحّل البيانات، ثم ننشر الكود، ثم نحذف العمود القديم في إصدار لاحق.
3. **حسابات قاعدة البيانات في الإنتاج (`Least Privilege`):**
   * حساب التطبيق التشغيلي (`app_runtime_user`) يُمنح `INSERT, SELECT` فقط على `aud.AuditLogs` (مع `DENY UPDATE, DELETE`) إضافةً إلى الـTrigger.
   * حساب الـMigrations (`db_migrator_user`) يُستخدم فقط داخل CI/CD Pipeline أثناء النشر ولا يُستخدم في Runtime الـAPI.
4. **قواعد البيانات الإلزامية في كل Migration قادمة (`Phase 6–16`):**
   * `UNIQUEIDENTIFIER` (`Guid.CreateVersion7()`) للمفاتيح الأساسية.
   * `DECIMAL(18,2)` لكل المبالغ المالية (الأسعار، المقدمات، الصفقات، العمولات).
   * `DATETIME2(3)` بتوقيت `UTC` لكل التواريخ.
   * `ROWVERSION` لكل كيان معرض للتزامن (`Units`, `Leads`, `Deals`, `Commissions`, `Conversations`).
   * `ON DELETE NO ACTION` لمنع الحذف المتسلسل العرضي + Filtered Unique Indexes (`WHERE [IsDeleted] = 0`).
