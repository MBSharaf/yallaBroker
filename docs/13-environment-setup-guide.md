# دليل إعداد بيئة التشغيل والتطوير (Phase 5 — Environment Setup Guide)
# Backend (.NET 10 LTS + Microsoft SQL Server + Docker)

> **معرّف الوثيقة:** `DOC-13` | **المرحلة:** `Phase 5 — Backend & Infrastructure Foundation`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **نظام التشغيل المرجعي محلياً:** Windows 10/11 (PowerShell 5.1+) — وLinux في بيئة CI/CD والإنتاج.

---

## 0. التشغيل السريع بدون Docker (الطريقة الحالية)

المطلوب: `.NET SDK 10` و`Node.js` و`SQL Server LocalDB`.

```powershell
# نافذة 1: الـAPI على http://localhost:5080 (ينشئ .env وقاعدة البيانات وأول أدمن تلقائياً)
powershell -ExecutionPolicy Bypass -File "d:\real state\infra\scripts\run-api.ps1"
```
```powershell
# نافذة 2: الويب على http://localhost:5173
cd "d:\real state\clients"; npm.cmd install; npm.cmd run dev
```
```powershell
# نافذة 3: الموبايل (انسخ .env.example إلى .env داخل apps/mobile وضع عنوان الـAPI أولاً)
cd "d:\real state\clients\apps\mobile"; npx.cmd expo start
```
* بيانات دخول الأدمن: `PLATFORM_ADMIN_EMAIL` و`PLATFORM_ADMIN_PASSWORD` في `.env`. غيّرها قبل أي استخدام حقيقي.
* رسائل صفحة «تواصل معنا» تصل إلى `CONTACT_EMAIL`، وإن كان فارغًا فإلى `PLATFORM_ADMIN_EMAIL`. خارج التطوير لا يعمل السيرفر إذا كان الاثنان فارغين.
* الإيميلات في التطوير تُحفظ ملفات HTML في `backend/src/Platform.Api/App_Data/emails`، والمستندات المرفوعة على القرص (`STORAGE_PROVIDER=Local`).
* الموبايل الحقيقي يحتاج أن يستمع الـAPI على عنوان الشبكة وليس `localhost` فقط.

---

## 1. المتطلبات الأساسية على جهاز المطور (Prerequisites)

| الأداة | الإصدار المطلوب | طريقة التحقق (PowerShell) | ملاحظات |
| :--- | :--- | :--- | :--- |
| **`.NET SDK`** | `.NET 10.0 LTS` (أو `.NET 11` مع `net10.0` Runtime) | `dotnet --info` | المشروع يستهدف `net10.0` LTS رسمياً في `backend/Directory.Build.props`. |
| **`Docker Desktop`** | أحدث إصدار مستقر (WSL 2 Backend) | `docker --version; docker compose version` | مطلوب لتشغيل `SQL Server 2022` و`Redis 7` و`MinIO` واختبارات `Testcontainers.MsSql`. |
| **`Git`** | `2.40+` | `git --version` | الفرع الأساسي `main`. |
| **`dotnet-ef` CLI** *(اختياري)* | `10.0.x` | `dotnet ef --version` | لتوليد الـMigrations لاحقاً: `dotnet tool install --global dotnet-ef --version 10.0.12`. |

---

## 2. إعداد ملف البيئة والأسرار (Zero Secrets in Git)

> **قاعدة أمنية إلزامية:** يُمنع منعاً باتاً وضع أي كلمة مرور أو مفتاح JWT أو Connection String حقيقي داخل `appsettings.json` أو `appsettings.Development.json` أو رفع ملف `.env` إلى Git (محمي في `.gitignore`).

### الخطوة 1: إنشاء ملف `.env` المحلي
```powershell
Copy-Item ".env.example" ".env"
```
افتح ملف `.env` وعدّل القيم المحلية (`MSSQL_SA_PASSWORD`, `SQL_SERVER_CONNECTION_STRING`, `JWT_SIGNING_KEY`, إلخ).

### الخطوة 2: تخزين Connection String عبر `dotnet user-secrets` (موصى به للتطوير)
```powershell
cd "d:\real state\backend\src\Platform.Api"
dotnet user-secrets init
dotnet user-secrets set "ConnectionStrings:SqlServer" "Server=localhost,1433;Database=RealEstateB2B;User Id=sa;Password=<YOUR_STRONG_LOCAL_PASSWORD>;TrustServerCertificate=True;Encrypt=False;MultipleActiveResultSets=False;"
```
*(يمكن بدلاً من ذلك ضبط متغير البيئة `SQL_SERVER_CONNECTION_STRING` في الجلسة).*

---

## 3. تشغيل البنية التحتية المحلية عبر Docker Compose

يضم ملف [docker-compose.yml](../infra/docker/docker-compose.yml) ثلاث خدمات جاهزة بـHealth Checks:
1. **`sqlserver`** (`mcr.microsoft.com/mssql/server:2022-latest` — المنفذ `1433`)
2. **`redis`** (`redis:7-alpine` — المنفذ `6379`)
3. **`s3storage`** (`rustfs/rustfs:latest` — بديل مفتوح المصدر Apache-2.0 متوافق 100% مع S3/MinIO — API على `9000`، لوحة التحكم على `9001`)

### أوامر التشغيل والإيقاف
```powershell
# تشغيل الحاويات في الخلفية باستخدام ملف .env
docker compose --env-file .env -f infra/docker/docker-compose.yml up -d

# التحقق من أن جميع الخدمات أصبحت Healthy
docker compose -f infra/docker/docker-compose.yml ps

# إيقاف الخدمات مع الحفاظ على البيانات
docker compose -f infra/docker/docker-compose.yml down

# إيقاف ومسح البيانات المحلية بالكامل (للبدء من الصفر)
docker compose -f infra/docker/docker-compose.yml down -v
```

---

## 4. استعادة الحزم وبناء المشروع وتشغيله

### 4.1 استعادة الحزم والبناء (`Warnings As Errors` + `NuGet Audit`)
```powershell
cd "d:\real state\backend"
dotnet restore RealEstatePlatform.sln
dotnet build RealEstatePlatform.sln --no-restore
```
* **تأكيد أمني:** يفعّل ملف [Directory.Packages.props](../backend/Directory.Packages.props) خاصية `CentralPackageTransitivePinningEnabled=true` مما يضمن **صفر ثغرات أمنية معروفة (`NU1902`/`NU1903`)** وصفر تحذيرات (`TreatWarningsAsErrors=true`).

### 4.2 تطبيق قاعدة البيانات وتشغيل الـAPI
```powershell
# 1) تطبيق Migrations + سياسات SQL Server RLS تلقائياً
dotnet ef database update --project src/Platform.Infrastructure --startup-project src/Platform.Api

# 2) تشغيل الـAPI
dotnet run --project src/Platform.Api
```

### 4.3 الروابط المتاحة بعد التشغيل (بيئة Development)
| الرابط | الوظيفة |
| :--- | :--- |
| `http://localhost:5080/health/live` | فحص حياة العملية (Liveness — بدون اتصال قاعدة بيانات) |
| `http://localhost:5080/health/ready` | فحص الجاهزية (Readiness — يتحقق من اتصال SQL Server الفعلي) |
| `http://localhost:5080/api/v1/system/info` | نقطة فحص الإصدار `v1` وعدد الإعدادات المحمّلة من قاعدة البيانات |
| `http://localhost:5080/docs` | واجهة توثيق `Scalar OpenAPI` التفاعلية |
| `http://localhost:5080/openapi/v1.json` | مخطط OpenAPI JSON الرسمي |

---

## 5. تشغيل الاختبارات التلقائية

```powershell
cd "d:\real state\backend"

# 1) التشغيل السريع بدون Docker (Unit + Integration SQLite + Security Pipeline + Migration Sync)
dotnet test RealEstatePlatform.sln --filter "Category!=RequiresSqlServer" --verbosity normal

# 2) التشغيل الكامل على SQL Server موجود بالفعل، بدون Docker
$env:TEST_SQLSERVER = 'Server=(localdb)\MSSQLLocalDB;Integrated Security=True;TrustServerCertificate=True'
dotnet test RealEstatePlatform.sln

# 3) التشغيل الكامل شاملاً SQL Server 2022 RLS الحقيقي عبر Testcontainers.MsSql (يتطلب Docker Desktop يعمل)
dotnet test RealEstatePlatform.sln --verbosity normal
```

---

```powershell
# الويب والموبايل
cd "d:\real state\clients"
npm.cmd run typecheck; npm.cmd run lint; npm.cmd test
npm.cmd run test:e2e                              # الويب. اختبارات الـAPI تُتخطى إذا لم يكن يعمل
npm.cmd run test:e2e -w @yallabroker/mobile       # الموبايل داخل متصفح، يتطلب تشغيل الـAPI
```

---

## 6. حل المشاكل الشائعة على Windows (Troubleshooting)

1. **خطأ `SQL Server connection string is missing` عند تشغيل `Platform.Api`:**
   * تأكد من ضبط `ConnectionStrings:SqlServer` في `dotnet user-secrets` أو متغير البيئة `SQL_SERVER_CONNECTION_STRING` قبل التشغيل.
2. **خطأ `Docker` غير متاح لاختبارات `Testcontainers.MsSql`:**
   * شغّل **Docker Desktop** وتأكد من عمل `docker ps` بدون أخطاء؛ في حال عدم تثبيت Docker مؤقتاً استخدم الفلتر `--filter "Category!=RequiresSqlServer"`.
3. **رسالة منع تشغيل `npm.ps1` في PowerShell 5.1 (مستقبلاً عند بدء كود الويب والموبايل):**
   * استخدم `npm.cmd` بدلاً من `npm`، أو فعّل سياسة المستخدم فقط: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
4. **صلاحيات Registry للـ`.NET CLI Telemetry` في البيئات المقيّدة:**
   * عيّن `$env:DOTNET_CLI_TELEMETRY_OPTOUT="1"; $env:DOTNET_SKIP_FIRST_TIME_EXPERIENCE="1"`.
