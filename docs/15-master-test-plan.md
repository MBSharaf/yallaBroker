# خطة الاختبار وضمان الجودة الشاملة (Phase 5 — Master Test & QA Plan)
# Backend (.NET 10 + SQL Server RLS) + Future Web & Mobile Parity

> **معرّف الوثيقة:** `DOC-15` | **المرحلة:** `Phase 5 — Backend & Infrastructure Foundation`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **مبدأ الجودة الذهبي:** لا تُعتمد أي مرحلة أو تُغلق إلا بتشغيل الاختبارات فعلياً ورصد نتائجها الحقيقية (**ممنوع تماماً** تسجيل أي اختبار غير منفذ كـ`Passed`؛ يُسجّل بصدق `Blocked` مع السبب حتى تتوفر بيئته).

---

## 1. هرم الاختبارات خماسي الطبقات (5-Layer QA Pyramid)

| الطبقة | المشروع / الأداة | ماذا تختبر؟ | متى تعمل؟ |
| :--- | :--- | :--- | :--- |
| **1. Unit Tests** | `backend/tests/Platform.UnitTests` (`xUnit 2.9.3` + `Shouldly 4.3.0`) | قواعد الدومين (`Result`, `TenantContext`, `BaseEntity GUID v7`), منطق الخدمات، `EF Core Global Query Filters`, `Soft Delete`, `Concurrency`, `AuditLogs Immutability`, `Outbox`. | محلياً في كل Commit وداخل CI (`< 5` ثوانٍ). |
| **2. Integration & API Tests** | `backend/tests/Platform.IntegrationTests` (`WebApplicationFactory` + `SQLite` + `Testcontainers.MsSql 4.17.0`) | HTTP Pipeline الكامل: `API Versioning (/api/v1/...)`, `Health Checks (/health/live, /health/ready)`, `Security Headers`, `Correlation ID`, `RFC 9457 ProblemDetails`, `Rate Limiting`, واختبارات SQL Server الحقيقية (`ROWVERSION`, Migrations). | محلياً وداخل CI (واختبارات `RequiresSqlServer` تعمل فور تشغيل Docker Desktop وفي GitHub Actions Linux). |
| **3. Multi-Tenant & Security Tests** | `backend/tests/Platform.SecurityTests` (`xUnit` + `Shouldly` + `Testcontainers.MsSql`) | حظر تزوير `X-Tenant-Id`، ربط `sp_set_session_context` وتصفيره عند Anonymous، مطابقة Migration Snapshot (`Zero Pending Changes`)، واختبارات محرك **SQL Server RLS** (حتى مع `.IgnoreQueryFilters()`, `BLOCK PREDICATE`, `MaxPoolSize=2` connection pooling, وTrigger `50403` على `AuditLogs`). | إلزامية في كل مرحلة (`Phase 5–17`) بدون استثناء! |
| **4. Web & Mobile E2E Tests** *(عند بدء واجهات المستخدم)* | `Vitest` + `Playwright` + `axe-core` (Web) / `Jest` + `RNTL` + `Maestro` (Mobile) | تدفقات المستخدم الكاملة الـ14 الموثقة في `06-rtm.md`، عربي RTL / إنجليزي LTR، Responsive، والصلاحيات على الواجهة. | تبدأ فور تسليم صاحب المشروع للتصاميم الجاهزة وتنفيذ واجهات Web & Mobile. |
| **5. Load, Stress & Hardening** | `k6` + `OWASP ZAP` + Regression Suite (`Phase 17`) | زمن الاستجابة `P95 < 300ms`، التزامن على حجز الوحدات (`ROWVERSION`)، `Anti-Spam` اليومي، وأمن الـWebhooks. | `Phase 17 — Full System Testing & Hardening`. |

---

## 2. مصفوفة اختبارات `Phase 5` الفعلية والمنفذة

### أ. اختبارات نُفذت فعلياً محلياً (بدون الحاجة لـDocker) — **20/20 Passed (100%)**
| المشروع | ملف الاختبار | عدد الاختبارات | ما تم التحقق منه فعلياً |
| :--- | :--- | :-: | :--- |
| **`Platform.UnitTests`** | [TenantContextTests.cs](../backend/tests/Platform.UnitTests/TenantContextTests.cs) | 5 | الهوية الافتراضية Anonymous بلا Bypass، حظر موظف بلا TenantId، حظر PlatformAdmin بـTenantId، حصر `IsPlatformVip` بشركات التسويق فقط، وإعادة التصفير الكامل. |
| **`Platform.UnitTests`** | [ResultAndEntityTests.cs](../backend/tests/Platform.UnitTests/ResultAndEntityTests.cs) | 2 | قواعد `Result<T>` للنجاح والفشل وتوليد مفاتيح `GUID v7` المتسلسلة وغير الفارغة. |
| **`Platform.UnitTests`** | [EfCoreFoundationTests.cs](../backend/tests/Platform.UnitTests/EfCoreFoundationTests.cs) | 5 | عزل `Global Query Filter` بين شركتين، تحويل الحذف لـ`Soft Delete` مع الاحتفاظ بالصف، حظر تعديل/حذف `AuditLogs`، تعارض التزامن `DbUpdateConcurrencyException`، وحفظ `OutboxMessages` بـ`CorrelationId`. |
| **`Platform.IntegrationTests`** | [ApiFoundationTests.cs](../backend/tests/Platform.IntegrationTests/ApiFoundationTests.cs) | 3 | `/health/live` و`/health/ready` مع ترويسات الأمان و`X-Correlation-Id`، قراءة `/api/v1/system/info` من قاعدة البيانات (`platformSettingsLoaded = 2`)، ورفض المسار غير المرقّم `/api/system/info` بـ`404`. |
| **`Platform.SecurityTests`** | [TenantSecurityPipelineTests.cs](../backend/tests/Platform.SecurityTests/TenantSecurityPipelineTests.cs) | 5 | تجاهل كامل لترويسات وQuery Strings المزورة (`X-Tenant-Id`, `X-System-Bypass`)، قبول Claims الموثّقة فقط وتجاهل الهيدر المتعارض، ربط وتصفير باراميترات `sp_set_session_context`، التحقق من عدم استخدام الـSchema المحجوز `sys` في سكربتات RLS، وإثبات **صفر تغييرات معلّقة** بين `PlatformDbContext` و`Migration Snapshot`. |

### ب. اختبارات محرك SQL Server 2022 وS3 الحقيقية (`Testcontainers.MsSql` + `Docker RustFS S3`) — **100% Passed على Docker**
| المشروع | ملف الاختبار | عدد الاختبارات | الحالة المحلية الحالية | ما تم التحقق منه فعلياً |
| :--- | :--- | :-: | :--- | :--- |
| **`Platform.IntegrationTests`** | [SqlServerFoundationTests.cs](../backend/tests/Platform.IntegrationTests/SqlServerFoundationTests.cs) | 1 | **✅ Passed (Docker SQL Server 2022)** | تطبيق Migrations و`ROWVERSION` على SQL Server 2022 حقيقي. |
| **`Platform.IntegrationTests`** | [S3StorageIntegrationTests.cs](../backend/tests/Platform.IntegrationTests/S3StorageIntegrationTests.cs) | 1 | **✅ Passed (Docker RustFS S3)** | إنشاء Bucket + SigV4 Presigned PUT/GET + فحص `Magic Bytes` + الحذف على خادم S3 حقيقي (`localhost:9000`). |
| **`Platform.SecurityTests`** | [SqlServerRlsIsolationTests.cs](../backend/tests/Platform.SecurityTests/SqlServerRlsIsolationTests.cs) | 6 | **✅ Passed (Docker SQL Server 2022)** | عزل SQL Server RLS على `core/aud/idn/tms` حتى مع `.IgnoreQueryFilters()`، رفض Cross-Tenant عبر `BLOCK PREDICATE`، اختبار `MaxPoolSize=2`، وحظر تعديل/حذف `AuditLogs` برمز `50403`. |
| **`Platform.SecurityTests`** | [CatalogVisibilityRlsTests.cs](../backend/tests/Platform.SecurityTests/CatalogVisibilityRlsTests.cs) | 4 | **✅ Passed (Docker SQL Server 2022)** | عزل `Dual VIP` الكامل + `InventoryVisibilityGrants` + إخفاء الوحدات الموقوفة (`Suspended`) والكيانات المحذوفة منطقياً + عزل `Posts`/`UnitOffers`/`CatalogAssets` وحظر الكتابة. |

---

### ج. آخر تشغيل فعلي شامل (`2026-12-21` — Docker SQL Server 2022 + Docker RustFS S3 + SQLite WAL CI)
| المجموعة | النتيجة | البيئة |
| :--- | :---: | :--- |
| **Backend `Platform.UnitTests`** | **24 / 24 Passed** | .NET 10 LTS |
| **Backend `Platform.IntegrationTests`** | **52 / 52 Passed** | SQLite WAL (CI) + Docker SQL Server 2022 + Docker RustFS S3 |
| **Backend `Platform.SecurityTests`** | **25 / 25 Passed** | Pipeline + Zero-Drift Migrations + 10 اختبارات Docker SQL Server 2022 RLS |
| **إجمالي Backend** | **101 / 101 Passed (100%)** | صفر تحذيرات (`WarningsAsErrors`) + صفر ثغرات NuGet Audit |
| **`packages/core` / `packages/ui` / `apps/web` (Vitest)** | **21 / 8 / 2 Passed** | Node + TypeScript Strict + ESLint (0 errors) |
| **الموبايل (`@yallabroker/mobile` Jest + RNTL)** | **7 / 7 Passed** | Node |
| **بناء الويب الإنتاجي + نسخة GitHub Pages** | **Built** | Vite 8 (`npm run build` خالٍ 100% من البيانات النموذجية + `VITE_SAMPLE_DATA=true` للعرض) |
| **الويب (Playwright + axe) — آخر تشغيل حي** | **70 Passed** | Chrome (منها 8 على API حقيقي) |
| **الموبايل (رحلات كاملة) — آخر تشغيل حي** | **4 Passed** | `react-native-web` على API حقيقي |
| **الموبايل على جهاز فعلي / محاكي (Maestro) ونسخة iOS** | **Blocked** | يتطلب جهاز/محاكي محلي وmacOS/EAS لـiOS |

---

## 3. بوابات الجودة الإلزامية لكل مرحلة قادمة (`Phase 6–18`)

لا يُسمح بالانتقال من أي مرحلة إلى التي تليها إلا بعد اجتياز:
1. **`dotnet restore`:** صفر ثغرات أمنية في NuGet Audit (`NU1902`/`NU1903`).
2. **`dotnet build`:** صفر أخطاء وصفر تحذيرات (`TreatWarningsAsErrors=true`).
3. **`Migration Drift Check`:** نجاح `SqlServerMigrationSnapshot_ShouldHaveZeroPendingModelChanges`.
4. **اختبارات المرحلة الخاصة بها:** Unit + API Integration + Multi-Tenant Isolation / Authorization Negative Tests (`401`/`403`/`404` بين Tenant A وTenant B).
5. **اختبارات SQL Server RLS الحقيقية (`Testcontainers.MsSql`):** تشغيل كامل في CI (ومحلياً فور توفر Docker Desktop).
6. **موافقة صاحب المشروع الصريحة** بعد استلام التقرير المرحلي ذي الأقسام التسعة.

---

### اختبارات خطة التحكم (المستند 20)

`ClientControlApiTests`، `AdminProtectionApiTests`، `AdminControlApiTests`، `CompanyControlApiTests` بيغطوا الحماية، والحجز، والموافقات، والاعتراض، وعزل كل شركة عن التانية.

## 4. خط الأنابيب التلقائي (CI/CD Quality Gate)

تم تجهيز ملف [.github/workflows/backend-ci.yml](../.github/workflows/backend-ci.yml) ليعمل تلقائياً عند كل `Push` أو `Pull Request` على `main` و`develop` على خادم `ubuntu-latest` (المجهز بـDocker مسبقاً) وينفّذ بالترتيب:
1. `dotnet restore RealEstatePlatform.sln`
2. `dotnet build RealEstatePlatform.sln --configuration Release --no-restore`
3. `dotnet test tests/Platform.UnitTests/...`
4. `dotnet test tests/Platform.IntegrationTests/...` *(شاملاً `SqlServerFoundationTests` على SQL Server 2022 حقيقي)*
5. `dotnet test tests/Platform.SecurityTests/...` *(شاملاً `SqlServerRlsIsolationTests` الأربعة على SQL Server 2022 حقيقي)*
