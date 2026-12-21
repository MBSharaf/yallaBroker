# حزمة وثائق المشروع — منصة التعاون العقاري (Real Estate B2B SaaS — Web + Mobile)

مرحباً بك وبفريقك! يضم هذا المجلد (`d:\real state\docs\`) **الحزمة التخطيطية الكاملة والمعتمدة** للمشروع (بعد انتهاء Phase 0 & Phase 1)، مُنظّمة لتسهيل المراجعة التجارية والتقنية قبل بدء مراحل التفصيل الهندسي والبرمجة:

## دليل قراءة الملفات (بالترتيب المقترح لفريقك)

| # | الملف | لمن يناسب؟ | ماذا ستجد بداخله؟ |
| :-: | :--- | :--- | :--- |
| 1 | **[SYSTEM_OVERVIEW_SIMPLE_GUIDE.md](./SYSTEM_OVERVIEW_SIMPLE_GUIDE.md)** | صاحب المشروع، الإدارة، المبيعات، الشركاء، وأي قارئ غير تقني | **شرح مفصل ومبسط جداً للسيستم بالكامل** بالعربية السهلة: المشكلة، القواعد الـ5، كل شاشة وموديول على الويب والموبايل، العزل الأمني بقفلين، وقصة واقعية لرحلة شقة من النشر حتى العمولة. |
| 2 | **[TECH_STACK_AND_FEATURES.md](./TECH_STACK_AND_FEATURES.md)** | الفريق التجاري + الفريق التقني | **دليل المميزات الكاملة (12 موديولاً)** + **التقنيات المعتمدة** (`.NET 10 LTS`، `SQL Server RLS`، `React 19 + Base UI`، `React Native + Expo`، `Docker`) + الهوية البصرية المعتمدة. |
| 3 | **[MASTER_PROJECT_PLAN.md](./MASTER_PROJECT_PLAN.md)** | إدارة المشروع + الفريق التقني | **الخطة الكاملة للمشروع (Phases 0–18)**: القرارات الـ12 المعتمدة، هيكل الـ**Shared Monorepo** وتنظيم ملفات وإجراءات تطبيق الموبايل، المهام والاختبارات الإلزامية لكل مرحلة (Backend + Web + Mobile)، وقائمة المخرجات الـ25+. |
| 4 | **[BUSINESS_AND_MARKET_STUDY.md](./BUSINESS_AND_MARKET_STUDY.md)** | صاحب المشروع + الفريق التجاري والمالي | **دراسة السوق المصري والمنافسين والتشريعات (`GOEIC` / `Egypt MLS`)** + التقييم المحايد `/10` + **جدول الأسعار الرسمي المعتمد وعرض الإطلاق (25%)**. |
| 5 | **[03-business-analysis.md](./03-business-analysis.md)** | أصحاب القرار + المحللون | **تحليل الأعمال (`Phase 2`)**: الرؤية، أصحاب المصلحة، الأهداف ومؤشرات القياس، **قواعد العمل الملزمة الـ19 (`BR-01`–`BR-19`)**، القيود، وSWOT. |
| 6 | **[04-prd.md](./04-prd.md)** | فريق المنتج والبرمجة والـQA | **وثيقة متطلبات المنتج الكاملة (`PRD — Web + Mobile`)**: 8 شخصيات، **31 متطلباً وظيفياً (`FR-01`–`FR-31`)** بمعايير قبول `Given/When/Then` لكل موديول، و10 متطلبات غير وظيفية (`NFR-01`–`NFR-10`). |
| 7 | **[05-permissions-matrix.md](./05-permissions-matrix.md)** | الأمن والـBackend والـFrontend | **مصفوفة الصلاحيات الكاملة (`RBAC + Permission Builder`)**: جميع مفاتيح الصلاحيات، الأدوار الـ22 القابلة للتخصيص، معادلة التقييم، ومنع تصعيد الصلاحيات وحياد الإدارة. |
| 8 | **[06-rtm.md](./06-rtm.md)** | الـQA وإدارة الجودة | **مصفوفة تتبع المتطلبات (`RTM`) وتدقيق `Phase 2`**: ربط كل قاعدة ومتطلب والـ14 سيناريو E2E باختبارات Backend وWeb وMobile. |
| 9 | **[07-system-architecture.md](./07-system-architecture.md)** | المهندسون المعماريون وفريق التطوير | **المعمارية الشاملة (`Phase 3`)**: Modular Monolith (10 موديولات)، مخططات التدفق (`Dual Auth/RLS`, `Smart AI Import`, `Dual VIP`, `Human Takeover`, `Notifications/Launch Boost`)، وبيئات النشر. |
| 10 | **[08-sql-server-erd-and-schema.md](./08-sql-server-erd-and-schema.md)** | مهندسو قواعد البيانات والـBackend | **تصميم قاعدة بيانات `SQL Server` الكامل (`ERD` لـ52 كياناً)**: أنواع البيانات (`GUID v7`, `DECIMAL(18,2)`, `ROWVERSION`)، الفهارس، **دوال وسياسات `SQL Server RLS`**، وحماية `AuditLogs`. |
| 11 | **[09-api-documentation.md](./09-api-documentation.md)** | مطورو الـBackend والويب والموبايل | **مواصفات `REST API v1 / OpenAPI`**: الترويسات، `Dual Auth`، أخطاء `RFC 9457`، وكتالوج جميع الـEndpoints عبر الموديولات الـ12. |
| 12 | **[10-ai-webhook-contracts.md](./10-ai-webhook-contracts.md)** | **فريق `AI Automation`** + الـBackend | **عقود تكامل الذكاء الاصطناعي والـWebhooks**: توقيع `HMAC-SHA256`، `Idempotency`، أمثلة JSON كاملة للشات و`Human Takeover` و`AI Excel Parsing`، و`Authorized Live Inventory APIs` الملتزمة بـ`Dual VIP`. |
| 13 | **[11-security-and-multitenancy.md](./11-security-and-multitenancy.md)** | الأمن السيبراني والـQA | **هندسة الأمان وعزل الشركات**: نموذج التهديدات `STRIDE`، ضوابط `OWASP ASVS / API Top 10 / MASVS`، أمان `Connection Pooling` وCache والملفات، وتدقيق `Phase 3`. |
| 14 | **[13-environment-setup-guide.md](./13-environment-setup-guide.md)** | مطورو الـBackend والـDevOps | **دليل إعداد البيئة والتشغيل (`Phase 5`)**: `.NET 10 LTS`، تشغيل `Docker Compose` (`SQL Server 2022`, `Redis`, `MinIO`)، `user-secrets`، وتشغيل الاختبارات. |
| 15 | **[14-database-migration-guide.md](./14-database-migration-guide.md)** | مهندسو قواعد البيانات والـBackend | **دليل Migrations وSQL Server RLS (`Phase 5`)**: الـ13 Schema (استخدام `core` بدلاً من `sys` المحجوز)، `InitialFoundationAndRls`، واختبار Zero Drift وقواعد Rollback. |
| 16 | **[15-master-test-plan.md](./15-master-test-plan.md)** | فريق الجودة والـBackend | **خطة الاختبار الشاملة (`Phase 5`)**: هرم الاختبارات خماسي الطبقات، نتائج `20/20 Passed` المحلية، واختبارات `Testcontainers.MsSql` الـ5 وCI Pipeline. |

---

## حالة المشروع الحالية
* **المراحل المكتملة 100%:** **`Phase 0–8`** بالكامل (9 من 19 مرحلة — **47.4%**)، شاملة الباكاند (`.NET 10 LTS` + `SQL Server 2022 RLS` + `Docker Stack: SQL Server 2022 + Redis 7 + RustFS S3`) وواجهات الويب والموبايل.
* **المرحلة القادمة:** **`Phase 9 — Global Marketplace, Communities, Feed & Search`**.
* **رابط العرض التفاعلي المباشر للشركاء (بيانات تجريبية مؤقتة على GitHub Pages فقط):** `https://mbsharaf.github.io/yallaBroker/` *(تُزال تلقائياً من أي بناء سيرفر إنتاجي حقيقي؛ البناء الإنتاجي خالٍ 100% من أي بيانات تجريبية)*.
* **نتائج الاختبارات الفعلية (100% خضراء):** **101 / 101** اختبار باكاند (`Unit: 24`, `Integration + RustFS S3 + SQL Server Docker: 52`, `Security + SQL Server 2022 RLS: 25`) + **38 / 38** اختبار للويب والموبايل والـCore. التفاصيل في [15-master-test-plan.md](./15-master-test-plan.md) وطريقة التشغيل في [13-environment-setup-guide.md](./13-environment-setup-guide.md).
