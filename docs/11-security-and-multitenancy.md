# هندسة الأمان وعزل الشركات وتدقيق المعمارية (Phase 3 — Security & Multi-Tenancy Architecture)
# التزام صارم بـ OWASP ASVS L2 + OWASP API Security Top 10 + OWASP MASVS (Mobile)

> **معرّف الوثيقة:** `DOC-11` | **المرحلة:** `Phase 3 — System Architecture & Database Design`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **المبدأ الأمني الصفري:** **Zero-Trust Multi-Tenancy** — لا نثق أبداً بالواجهة الأمامية (Web أو Mobile)، ولا نثق بمعرّفات الروابط، ولا نثق بطبقة أمان واحدة؛ كل وصول حساس يمر عبر **4 خطوط دفاع متتالية** (`Auth -> PBAC Policy -> EF Core Filter -> SQL Server RLS`).

---

## 1. نموذج التهديدات وضوابط المعالجة (STRIDE Threat Model & OWASP Mapping)

| التهديد / مخاطر OWASP | السيناريو المحتمل في منصتنا | خط الدفاع الهندسي المعتمد | مرحلة الاختبار (`Platform.SecurityTests`) |
| :--- | :--- | :--- | :--- |
| **BOLA / IDOR (API1:2023)** | مستخدم من Developer A أو Brokerage B يغير `UnitId / LeadId / DocumentId` في الرابط للوصول لبيانات شركة أخرى أو وحدة `My VIP Partners Only` | `TenantId` يُقرأ من Claims موثّقة فقط + **EF Core Filter** + **SQL Server RLS** + إرجاع `404 Not Found` لمنع اكتشاف وجود المعرّف | `Phase 6–17` (`Testcontainers.MsSql`) |
| **Broken Authentication (API2:2023)** | سرقة توكن بالـXSS على الويب، أو استمرار جلسة موظف محذوف على الموبايل، أو تخمين كلمات المرور | Web: `HttpOnly Secure SameSite Cookie + CSRF`؛ Mobile: `JWT 15m + Refresh Rotation + Reuse Detection` في `expo-secure-store`؛ `Account Lockout`؛ `TOTP MFA`؛ `Redis Revocation` فوري | `Phase 6 & 7` |
| **Broken Object Property Level Authorization / Mass Assignment (API3:2023)** | 1) شركة تسويق ترسل `"isPlatformVip": true` في طلب تحديث الملف!<br>2) ظهور `InternalNotes` للمطور في JSON الوسيط!<br>3) استنتاج العدد الدقيق لوحدات `Summary Only` من `totalCount`! | 1) **DTOs مخصصة مغلقة** (لا Binder مباشر للـEntities أبداً!)<br>2) فصل DTOs الوسيط عن المطور + **SQL RLS يمنع `IsInternal=1`**<br>3) Projection مجمّع لـ`Summary Only` بـ`totalCount: null` | `Phase 8, 9, 13` |
| **SQL Server Connection Pool Context Leak** | إعادة استخدام اتصال SQL Server من الـPool حاملاً `SESSION_CONTEXT('TenantId')` من طلب شركة سابقة | `TenantSessionContextInterceptor` يعيد كتابة المفاتيح الأربعة صراحةً (`TenantId`, `CompanyType`, `IsPlatformVip`, `IsSystemBypass`) في كل `ConnectionOpenedAsync` وتصفيرها لـ`NULL/0` للطلبات العامة | `Phase 5 & 6` (Pool-Reuse Stress Test) |
| **Broken Function Level Authorization & Privilege Escalation (API5:2023)** | موظف يمنح نفسه صلاحية أعلى، أو `Platform Admin` يحاول تعديل عمولة/صفقة شركة | معادلة `EffectivePermissions` + تحقق $p \in \text{Effective}(\text{Actor})$ + **Hard-Denied Guard** يمنع `ActorType=PlatformAdmin` من Endpoints العمولات والصفقات | `Phase 7, 14, 16` |
| **Cross-Tenant Cache Poisoning** | تسرب بيانات شركة A إلى شركة B عبر Redis أو TanStack Query | 1) **ممنوع** تخزين بيانات خاصة في Cache مشترك بدون بادئة<br>2) كل مفتاح Redis يبدأ بـ`t:{tenantId}:u:{userId}:...`<br>3) مسح كامل لـ`TanStack Query Cache` عند Logout أو `401` على الويب والموبايل | `Phase 6, 10, 17` |
| **AI Webhook Spoofing, Replay & Cross-Tenant AI Leak** | تزوير رد AI Agent، أو إعادة إرسال Webhook مرتين، أو محاولة Agent مطور A سحب بيانات مطور B أو وحدة `VIP` لوسيط غير مصرح | `HMAC-SHA256` بمفتاح مستقل لكل Tenant + `FixedTimeEquals` + نافذة `±300s` + `UQ_WebhookEvents_IdempotencyKey` + اشتقاق `DeveloperTenantId` من المفتاح و`BrokerageTenantId+IsPlatformVip` من `ConversationId` | `Phase 12 & 15` |
| **File Upload Attacks & CSV/Excel Formula Injection** | رفع ملف تنفيذي مقنّع بصورة، أو رابط مباشر لملف شركة، أو خلية Excel `=CMD|...` في `Smart AI Import` | التحقق من **Magic Bytes** والامتداد والحجم الأقصى + حفظ في Private Bucket بمسار `tenants/{tenantId}/...` + `Presigned URLs` (10 دقائق) + **Formula Injection Sanitizer** (`=`, `+`, `-`, `@`, `\t`, `\r`) قبل الـParsing والتصدير | `Phase 6, 8, 12, 15` |
| **SignalR Cross-Tenant Eavesdropping** | عميل يحاول الاشتراك في `Group` محادثة أو إشعارات شركة أخرى | التحقق البرمجي من `TenantId` وعضوية المستخدم في `Conversations` داخل `Hub.OnConnectedAsync` و`JoinConversation`، مع قطع الاتصال فور `Revocation` | `Phase 10 & 12` |
| **Mobile Storage & Network Risks (OWASP MASVS)** | تخزين Tokens في `AsyncStorage` المكشوف، أو بقاء شاشات حساسة في ذاكرة الهاتف بعد فصل موظف | تخزين إلزامي في **`expo-secure-store`** (Keychain/Keystore)، `HTTPS TLS 1.3` فقط، مسح كامل للكاش والذاكرة عند `401/Logout`، و`App Background Privacy` | `Phase 6–17` |
| **Rate Limiting & Anti-Spam Abuse (API4:2023)** | هجوم Brute Force على الدخول، أو إغراق شات الـAI، أو إرسال إشعارين `Launch Boost` في نفس اليوم | ASP.NET Core Rate Limiting الموزع عبر Redis (حدود صارمة على `/auth/*`, `/onboarding/*`, `/chat/messages`, `/public/teaser/*`) + قيد ذري في SQL Server لـ`DailySponsoredPushLimit` | `Phase 6, 10, 12, 16` |

---

## 2. ضوابط البنية التحتية والأسرار والرؤوس الأمنية (Infrastructure & AppSec Baseline)

* **إدارة الأسرار (`Secrets Management`):** ممنوع منعاً باتاً وضع أي `ConnectionString`، أو `JWT Signing Key`، أو `HMAC Secret`، أو `R2/S3 Credentials` داخل Git (فحص آلي في CI). يُستخدم `User Secrets` محلياً و`Azure Key Vault / Cloud Secrets Manager` في Staging وProduction.
* **رؤوس الحماية (`HTTP Security Headers`):** تفعيل `Strict-Transport-Security (HSTS)`، `X-Content-Type-Options: nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy: strict-origin-when-cross-origin`، و`Content-Security-Policy (CSP)` صارم على الويب.
* **سياسة `CORS`:** قائمة نطاقات صريحة ومحددة لكل بيئة (ممنوع `AllowAnyOrigin()` مع `AllowCredentials()`).
* **أمان `SQL Server`:**
  * استخدام حساب تطبيق بصلاحيات مقيّدة (`Least Privilege`): لا يملك `db_owner` في الإنتاج، وممنوع صراحةً بـ`DENY UPDATE, DELETE` على `aud.AuditLogs`.
  * تشفير الاتصال بـ`Encrypt=True; TrustServerCertificate=False` في Staging/Production، وتفعيل `TDE (Transparent Data Encryption)` للنسخ الاحتياطية وقاعدة البيانات.

---

## 3. تدقيق اكتمال وجودة المرحلة الثالثة (`Phase 3 Architecture & Security Quality Audit`)

| رقم الفحص | محور التدقيق المعماري والأمني | النتيجة المتوقعة | النتيجة الفعلية | الحالة |
| :---: | :--- | :--- | :--- | :---: |
| `QA-P3-01` | خلو بنية الموديولات الـ10 من الاعتماديات الدائرية (Zero Circular Dependencies) | كل موديول يملك جداوله ويتواصل بـContracts/Outbox فقط | تم تحديد Write Ownership الصارم لكل موديول في `07-system-architecture.md` | **PASSED** |
| `QA-P3-02` | تغطية جميع الكيانات الـ52 في SQL Server بـ`GUID v7` و`DECIMAL(18,2)` و`ROWVERSION` و`NO ACTION` | 0 أعمدة `FLOAT` مالية، 0 `CASCADE` على التاريخ | جميع الجداول والفهارس المركبة المبدوءة بـ`TenantId` موثقة في `08-sql-server-erd-and-schema.md` | **PASSED** |
| `QA-P3-03` | تغطية `SQL Server RLS` للعزل الفردي، الثنائي، `InternalNotes`، و**`Dual VIP` (`My VIP` + `EarlyAccess <= SYSUTCDATETIME()`)** | دوال `SCHEMABINDING` + أمان `Connection Pooling` | موثقة بـSQL صريح وقابل للتنفيذ والاختبار في `08-sql-server-erd-and-schema.md` | **PASSED** |
| `QA-P3-04` | اكتمال عقود `OpenAPI v1` (Web + Mobile) و`AI Automation Webhooks` (Chat + Takeover + AI Excel Parsing + Live Inventory Gateway) | عقود كاملة بأمثلة JSON وتوقيع `HMAC-SHA256` و`Idempotency` و`DLQ` | مكتملة في `09-api-documentation.md` و`10-ai-webhook-contracts.md` | **PASSED** |
| `QA-P3-05` | توحيد محرك إشعارات `Phase 10` لـ`Dual VIP` و`SponsoredLaunchBoost` مع `Anti-Spam` ذري | 0 تكرار لمحرك إشعارات ثانٍ | موثق في `07-system-architecture.md` (قسم 3.5) و`08` و`09` | **PASSED** |
| `QA-P3-06` | مطابقة `OWASP ASVS L2 / API Top 10 / MASVS` وعدم كتابة كود قبل `Phase 5` | 11 فئة تهديد معالجة بضوابط واختبارات + 0 ملفات كود | مكتملة في `11-security-and-multitenancy.md` | **PASSED** |
