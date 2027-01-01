# مواصفات واجهة البرمجة القياسية (Phase 3 — REST API v1 / OpenAPI Blueprint)
# موحدة لعملاء الويب (`React 19`) وتطبيق الموبايل (`React Native / Expo`)

> **معرّف الوثيقة:** `DOC-09` | **المرحلة:** `Phase 3 — System Architecture & Database Design`  
> **الإصدار:** `v1.0` | **المسار الأساسي:** `/api/v1` | **التوثيق الحي عند التنفيذ:** `OpenAPI 3.1 + Scalar UI` + توليد آلي لأنواع TypeScript في `clients/packages/shared-types`.

---

## 1. المعايير العامة للـAPI (Global API Conventions)

### 1.1 الترويسات والمصادقة والتعقب (Headers & Dual Auth)
| الترويسة / الآلية | الاستخدام | الملاحظة الأمنية |
| :--- | :--- | :--- |
| `Cookie: app_auth` و`app_refresh` + `X-CSRF-TOKEN` (من Cookie `XSRF-TOKEN`) | عملاء الويب (`apps/web`) | `HttpOnly; Secure; SameSite=Lax` (تمنع XSS) |
| `Authorization: Bearer <jwt>` | تطبيق الموبايل (`apps/mobile`) | Access Token قصير (15 دقيقة) + Refresh Rotation في `expo-secure-store` |
| `X-Client-Platform` | `web` / `ios` / `android` | لتتبع الأجهزة وإدارة الجلسات |
| `X-Device-Id` | معرّف الجهاز (للموبايل) | يُربط بـ`UserDevices` و`PushDeviceTokens` |
| `Accept-Language` | `ar` / `en` | رسائل تحقق وأخطاء مترجمة تلقائياً |
| `Idempotency-Key` | GUID فريد على عمليات الإنشاء/التأكيد الحساسة | يمنع تكرار `Lead` أو `Confirm Import` أو `Commission Payment` عند ضعف الإنترنت |
| `X-Correlation-Id` | يُعاد في كل Response | يربط الخطأ بسجلات `Serilog` و`AuditLogs` |

### 1.2 صيغة الترقيم والبحث والأخطاء الموحدة (`Pagination` & `RFC 9457 ProblemDetails`)
* **صيغة القوائم (`PagedResponse<T>`):**
  ```json
  {
    "items": [],
    "page": 1,
    "pageSize": 25,
    "totalCount": 142,
    "hasNextPage": true,
    "meta": { "hasSummaryOnlyProjects": true }
  }
  ```
  > **قيد `Summary Only`:** لأي مشروع/استعلام `SummaryOnly`، يُعاد `totalCount: null` للأعداد الفردية للوحدات وتُعرض فقط النماذج المجمّعة (`modelType`, `minPrice`, `areaRange`) لمنع استنتاج العدد الدقيق للمخزون!
* **صيغة الأخطاء القياسية (`application/problem+json` — RFC 9457):**
  ```json
  {
    "type": "https://api.platform.local/errors/concurrency-conflict",
    "title": "Unit availability conflict",
    "status": 409,
    "detail": "تم حجز هذه الوحدة أو تعديلها للتو بواسطة مستخدم آخر.",
    "errorCode": "UNIT_ROWVERSION_CONFLICT",
    "correlationId": "01948d7e-...",
    "errors": { "unitId": ["RowVersion mismatch"] }
  }
  ```
* **رموز HTTP المعتمدة:** `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request` (Validation), `401 Unauthorized`, `403 Forbidden`, `404 Not Found` (تُستخدم أيضاً عند حجب `VIP` أو `Tenant` آخر لمنع Enumeration!), `409 Conflict` (`ROWVERSION` / Duplicate / `Anti-Spam Limit`), `422 Unprocessable Entity`, `429 Too Many Requests`.

---

## 2. دليل نقاط النهاية الكامل (Complete API v1 Endpoints Catalog — 12 Modules)

### 2.1 المصادقة وتسجيل الشركات (`Identity` — `Phase 6`)
| Method | Endpoint | الصلاحية / النطاق | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/onboarding/document-requirements?country=EG&companyType=2` | Public | جلب مستندات التحقق المطلوبة ديناميكياً (تشمل `GOEIC` لمصر) |
| `POST` | `/api/v1/onboarding/companies/register` | Public (Rate-Limited) | تقديم طلب تسجيل شركة (`Developer` أو `Brokerage` فقط؛ رفض الأفراد!) |
| `POST` | `/api/v1/onboarding/companies/{id}/documents/presign` | Pending Owner | رابط رفع مؤقت (`Presigned PUT`) لمستند تحقق داخل مسار الشركة |
| `GET` | `/api/v1/onboarding/companies/me/status` | Company Owner | متابعة حالة الطلب (`Pending/UnderReview/Rejected/Approved`) وسبب الرفض |
| `PUT` | `/api/v1/onboarding/companies/me/resubmit` | Rejected Owner | تعديل المستندات وإعادة التقديم عند `AllowResubmission = true` |
| `POST` | `/api/v1/auth/login` | Public (Lockout-Protected) | دخول موحد: يصدر Cookie (Web) أو JWT+Refresh (Mobile) أو يطلب `MfaChallenge` |
| `POST` | `/api/v1/auth/refresh` | Refresh Cookie / Token | تجديد مع `Refresh Token Rotation` وكشف إعادة الاستخدام (`Reuse Detection`) |
| `POST` | `/api/v1/auth/logout` | Authenticated | إنهاء الجلسة الحالية وحذف `PushToken` المرتبط بالجهاز |
| `POST` | `/api/v1/auth/mfa/setup` & `/mfa/verify` | Authenticated | إعداد وتفعيل `TOTP MFA` |
| `POST` | `/api/v1/auth/password/forgot` & `/reset` | Public | استعادة كلمة المرور + إبطال جميع الجلسات النشطة |
| `GET` | `/api/v1/auth/sessions` & `DELETE /sessions/{id}` | Authenticated | عرض الأجهزة النشطة وإنهاء أي جلسة عن بُعد |
| `POST` | `/api/v1/auth/mfa/challenge` | Public (Challenge Token) | إكمال الدخول بكود MFA. الفشل المتكرر يقفل الحساب |
| `POST` | `/api/v1/auth/mfa/disable` | Authenticated | إيقاف MFA بعد التحقق |
| `GET` | `/api/v1/auth/me` | Authenticated | المستخدم الحالي وشركته وحالتها |
| `POST` | `/api/v1/auth/email/verify` & `/email/resend` | Public (Rate-Limited) | تأكيد البريد وإعادة إرسال الرابط |
| `POST` | `/api/v1/onboarding/companies/{id}/documents` | Pending / Rejected Owner | ربط الملف بعد رفعه، مع فحص نوعه وحجمه الفعليين |
| `PUT/GET` | `/api/v1/local-storage/{key}` | رابط موقّع مؤقت | بديل S3 في بيئة التطوير فقط |
| `GET` | `/api/v1/auth/login-activity` | Authenticated | سجل محاولات الدخول الناجحة والفاشلة |

### 2.2 إدارة الفريق وصانع الصلاحيات (`Teams` — `Phase 7`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/team/members` | `team.view` | قائمة موظفي الشركة فقط (Tenant RLS) + فلاتر الحالة والدور |
| `POST` | `/api/v1/team/invitations` | `team.invite` | إرسال دعوة موظف (تحقق `Anti-Privilege Escalation`!) |
| `POST` | `/api/v1/team/invitations/{id}/resend` & `DELETE /{id}` | `team.invite` | إعادة إرسال أو إلغاء الدعوة |
| `POST` | `/api/v1/team/invitations/accept` | Public (Token) | قبول الدعوة وربط الموظف بالشركة |
| `PATCH` | `/api/v1/team/members/{id}` | `team.edit` | تعديل بيانات/نطاق/فريق الموظف |
| `POST` | `/api/v1/team/members/{id}/deactivate` & `/reactivate` | `team.deactivate` | تعطيل/تفعيل مع إنهاء فوري لجلسات الويب والموبايل (حماية آخر Owner) |
| `DELETE` | `/api/v1/team/members/{id}` | `team.delete` | حذف منطقي آمن + طرد فوري + الاحتفاظ الكامل بـ`AuditLogs` |
| `GET/POST/PUT/DELETE` | `/api/v1/team/roles` | `roles.*` | إدارة الأدوار الجاهزة والمخصصة ومفاتيح صلاحياتها |
| `PUT` | `/api/v1/team/members/{id}/permission-overrides` | `roles.assign_permissions` | تطبيق منح/سحب استثنائي لموظف محدد (`Anti-Escalation`!) |
| `GET` | `/api/v1/team/my-permissions` & `/permissions/catalog` | Authenticated | صلاحياتي الفعلية، ومميزات مش في باقة الشركة (`lockedFeatures`)، وكتالوج الصلاحيات |
| `GET/POST/PUT/DELETE` | `/api/v1/team/groups` | `team.*` | الفرق الفرعية |
| `GET` | `/api/v1/team/members/{id}/activity` | `team.activity.view` | عرض نشاط الموظف داخل الشركة |

### 2.3 لوحة المطور، الاستيراد الذكي، `Dual VIP`، وبث واتساب (`Catalog` — `Phase 8`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/developer/overview` | Developer Auth | مؤشرات الأداء الحقيقية المحسوبة من SQL Server |
| `GET/PUT` | `/api/v1/developer/profile` | `company.profile.*` | إدارة الملف العام للشركة |
| `GET/POST/PUT/DELETE` | `/api/v1/developer/projects` | `projects.*` | CRUD المشروعات. التعديل يقبل `rowVersion`. لا يُحذف مشروع به وحدات محجوزة أو مباعة |
| `POST` | `/api/v1/developer/projects/{id}/status` | `projects.publish` | مسودة / منشور / مؤرشف |
| `GET/POST/PUT/DELETE` | `/api/v1/developer/units` | `units.*` | CRUD الوحدات مع بحث وفلترة وصفحات. `extras` فيه مكان الوحدة ونظام السداد: لو مابعتوش في `PUT` القيم الموجودة بتفضل، ولو اتبعت بيتبدل كله |
| `PATCH` | `/api/v1/developer/units/{id}/price` و`/status` | `units.price.edit` / `units.status.edit` | يتطلب `rowVersion`، ويرجع `409 UNIT_ROWVERSION_CONFLICT` إن تغيرت الوحدة |
| `GET` | `/api/v1/developer/units/{id}/history` | `units.view` | سجل الأسعار والحالات |
| `POST` | `/api/v1/developer/projects/{id}/price-sheet-imports` | `units.import_ai` | رفع `multipart/form-data` (حقل `file`)، حتى 5 ميجابايت و2,000 وحدة. يرجع المعاينة |
| `GET` | `/api/v1/developer/price-sheet-imports/{id}/preview` | `units.import_ai` | الفروق والأخطاء |
| `PUT` | `/api/v1/developer/price-sheet-imports/{id}/mapping` | `units.import_ai` | تصحيح مطابقة الأعمدة وإعادة المقارنة |
| `POST` | `/api/v1/developer/price-sheet-imports/{id}/confirm` | `units.import_ai` | حفظ الكل أو لا شيء. `skipErrors` لتجاهل الصفوف الخاطئة. تكرار الطلب آمن |
| `DELETE` | `/api/v1/developer/price-sheet-imports/{id}` | `units.import_ai` | تجاهل الملف |
| `GET` | `/api/v1/developer/projects/{id}/drawings` | `projects.view` | ملفات الـ PDF، حالة كل صفحة، ورسمة كل نموذج |
| `POST` | `/api/v1/developer/projects/{id}/drawings` | `projects.edit` | يبدأ رفع PDF: بيانات الصفحات (لحد 60)، ويرجّع رابط رفع لكل صفحة |
| `POST` | `/api/v1/developer/drawings/{jobId}/finish` | `projects.edit` | كل الصفحات اترفعت. الملف اللي بنفس الاسم يتبدّل، والقراءة تبدأ |
| `POST` | `/api/v1/developer/drawings/{jobId}/retry` | `projects.edit` | إعادة قراءة الصفحات اللي فشلت |
| `DELETE` | `/api/v1/developer/drawings/{jobId}` | `projects.edit` | مسح الملف ورسوماته |
| `POST` | `/api/v1/webhooks/ai/drawings` | توقيع HMAC | نتيجة صفحة من فريق الـ AI. العقد: `docs/n8n-drawings/README.md` |
| `GET/POST/DELETE` | `/api/v1/developer/vip-partners` و`/search?name=` | `visibility.vip_partners.manage` | قائمة الشركاء، والبحث بحرفين على الأقل |
| `PATCH` | `/api/v1/developer/units/{id}/visibility` و`/projects/{id}/visibility` | `visibility.manage_mode` / `visibility.early_access.toggle` | `mode` و`durationHours` (24 أو 48) |
| `POST` | `/api/v1/developer/whatsapp-broadcast/generate` | `posts.whatsapp_broadcast` | رسالة عربية أو إنجليزية. ترفض المحتوى غير العام بـ`409 CONTENT_NOT_PUBLIC` |
| `POST` | `/api/v1/public/contact` | Public | رسالة من صفحة «تواصل معنا». `fullName` و`email` و`topic` (`sales`, `support`, `billing`, `privacy`, `complaint`, `other`) و`message` (10 إلى 4,000 حرف)، و`phoneNumber` و`companyName` اختياريان. يرجع `202` مع `reference` ويرسل بريدًا إلى `CONTACT_EMAIL`. محدود بنفس حد محاولات الدخول (`429`) |
| `GET` | `/api/v1/public/projects/{id}` | Public | بيانات عامة فقط للمشروع المنشور، بدون أكواد أو أعداد |
| `POST` | `/api/v1/developer/units/bulk-update` | `units.view` + صلاحية التعديل المطلوبة | تحديث جماعي ذري حتى 200 وحدة (سعر % أو ثابت، حالة، ظهور) مع حماية الوحدات المباعة |
| `GET/POST/DELETE` | `/api/v1/developer/assets` و`/presign` | `projects.view` / `projects.edit` | رفع وإرفاق الصور والبروشورات (S3/RustFS/Local) مع فحص `Magic Bytes` |
| `GET/POST/PUT/DELETE` | `/api/v1/developer/posts` و`/{id}/status` و`/{id}/visibility` | `posts.*` | إدارة المنشورات (`Draft / Published / Scheduled / Archived`) مع نشر مجدول تلقائي |
| `GET/POST/PUT/DELETE` | `/api/v1/developer/offers` و`/{id}/stop` | `units.view` / `units.offers.manage` | إدارة وإيقاف العروض الخاصة على المشروع أو الوحدة |
| `GET/POST/DELETE` | `/api/v1/developer/visibility-grants` | `visibility.vip_partners.manage` | تخصيص مشروع أو وحدة لشركة تسويق بالاسم (مفروض داخل `SQL Server RLS`) |

### 2.4 السوق العقاري، المجتمعات، البحث، المحفوظات، ورابط واتساب (`Marketplace` — `Phase 9`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/marketplace/home` | `marketplace.view` | الصفحة الرئيسية شاملةً **`Featured / Sponsored Slot`** النشطة، أحدث المشروعات والعروض |
| `GET` | `/api/v1/marketplace/developers` & `/{id}` | `marketplace.view` | دليل المطورين المعتمدين وملف المطور العام |
| `GET` | `/api/v1/marketplace/search/units` & `/projects` | `marketplace.view` | بحث وفلاتر وترتيب فوري (تطبيق `Dual VIP` RLS وحجب أكواد وأعداد `Summary Only`!) |
| `GET` | `/api/v1/marketplace/units/{id}` | `marketplace.view` | تفاصيل وحدة (يعيد `404` إذا كانت `MyVipPartnersOnly` أو `EarlyAccess` غير مصرح بها!) |
| `GET` | `/api/v1/marketplace/units/{id}/client-share-card` | `marketplace.share_card` | بطاقة نظيفة للمشتري النهائي (صفر عمولات أو بيانات داخلية!) |
| `GET` | `/api/v1/marketplace/communities` & `/{id}/feed` | `marketplace.view` | المجتمعات + الـFeed + `Pinned Sponsored Post` |
| `POST/DELETE` | `/api/v1/marketplace/saved/projects/{id}` & `/units/{id}` | `marketplace.saved.manage` | حفظ/إلغاء حفظ (يرفض حفظ وحدة `VIP` غير مصرح بها!) |
| `POST` | `/api/v1/marketplace/campaigns/{id}/track` | `marketplace.view` | تسجيل خفيف لـ`Impression` أو `Click` في `SponsoredCampaignDailyStats` |
| `GET` | `/api/v1/public/teaser/{slug}` | **Public (Zero-Auth)** | صفحة الهبوط الآمنة لرابط `WhatsApp Broadcaster` (بيانات تسويقية عامة فقط؛ صفر وحدات خاصة/VIP!) |

### 2.5 المتابعة والإشعارات الموحدة ولوحة شركة التسويق (`Notifications` & `Brokerage` — `Phase 10–11`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `POST/DELETE` | `/api/v1/follows/developers/{developerId}` | `marketplace.follow.manage` | متابعة / إلغاء متابعة مطور |
| `GET` | `/api/v1/notifications` & `/unread-count` | Authenticated | الإشعارات مع Deep Links وعداد غير المقروء |
| `PATCH` | `/api/v1/notifications/{id}/read` & `/read-all` | Authenticated | تعيين كمقروء |
| `GET/PUT` | `/api/v1/notifications/preferences` | Authenticated | تفضيلات الإشعارات لكل نوع |
| `POST/DELETE` | `/api/v1/notifications/push-tokens` | Authenticated (Mobile) | تسجيل/إزالة توكن FCM / APNs / Expo Push للجهاز |
| `GET` | `/api/v1/brokerage/overview` & `/personal-dashboard` | Brokerage Auth | مؤشرات حقيقية لشركة التسويق والمساحة الشخصية للـBroker (بشارة `Verified VIP Badge` إن وُجدت) |

### 2.6 المحادثات والتدخل البشري (`Chat` — `Phase 12`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET/POST` | `/api/v1/conversations` | `chat.view` / `broker_chat.send` | قائمة المحادثات (مفلترة بـState وScope) وبدء محادثة مع مطور |
| `GET/POST` | `/api/v1/conversations/{id}/messages` | Participant Auth | جلب التاريخ وإرسال رسالة (نص، صورة، صوت، مستند، فيديو بـPresigned Upload) |
| `POST` | `/api/v1/developer/conversations/{id}/takeover` | `chat.takeover` | **استلام المحادثة من الـAI** (`AI Active -> Human Active`) وإيقاف AI فوراً |
| `POST` | `/api/v1/developer/conversations/{id}/handback` & `/close` | `chat.handback` / `chat.close` | إعادة المحادثة للـAI أو إغلاقها وتسجيل `TakeoverEndedAt` |
| `Hub` | `/hubs/realtime` (SignalR) | Authenticated (Cookie/JWT) | بث فوري للرسائل، `Typing`, `TakeoverBanner`, `UnreadCounter` (بالتحقق من عضوية المجموعة لكل Tenant!) |

### 2.7 العملاء (`Leads/CIL`)، الصفقات (`Deals`)، العمولات، المعرفة والتقارير (`Phase 13–15`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/leads` | `pipeline.leads.create` / `leads.create` + `Idempotency-Key` | تسجيل Lead (`CIL`) وإصدار **`ReferenceCode` + `Immutable SubmittedAtUtc`** |
| `GET/PATCH` | `/api/v1/leads/{id}` | Scoped Participant | عرض (بحجب `InternalNotes` للوسيط!)؛ وتعديل بيانات العميل للوسيط **فقط في `Pending / UpdateRequested`** |
| `POST` | `/api/v1/developer/leads/{id}/decision` | `leads.approve` / `leads.reject` / `leads.request_update` | قرار المطور وحده (قبول / رفض بسبب / طلب تحديث) وتعيين موظف |
| `POST` | `/api/v1/leads/{id}/notes` | Scoped Participant | إضافة ملاحظة (حقل `isInternal` مسموح للمطور فقط ويُرفض للوسيط!) |
| `GET/POST/PATCH` | `/api/v1/deals` & `/deals/{id}/status` | `deals.*` / `pipeline.deals.view` | إدارة الصفقات + حجز/بيع الوحدة ذرياً + `My Business Pipeline` بالفلاتر الكاملة |
| `GET/POST/PUT` | `/api/v1/developer/commissions/plans` & `/rules` | `commissions.plans.manage` | خطط وقواعد العمولات (مطور فقط؛ `403` للوسيط والإدارة!) |
| `GET/POST/PATCH` | `/api/v1/developer/commissions/records` & `/{id}/payments` | `commissions.*` | سجلات الاستحقاق والدفعات الجزئية/الكاملة (`DECIMAL(18,2)`) |
| `GET/POST/PUT/DELETE` | `/api/v1/knowledge/documents` | `knowledge.*` | إدارة مركز المعرفة وتصنيفاته وصلاحياته |
| `GET` | `/api/v1/reports/{type}` & `/reports/{type}/export` | `reports.view` / `reports.export` | التقارير التحليلية والتصدير (`CSV/Excel/PDF`) |

### 2.8 لوحة إدارة المنصة المركزية وحملات `Launch Boost` (`Platform Admin` — `Phase 6 & 16`)
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET/POST` | `/api/v1/admin/companies` & `/{id}/verify|approve|reject|suspend|reactivate` | `platform.companies.*` | مراجعة وقبول/رفض/تعليق الشركات + `AdminAuditLogs` |
| `PATCH` | `/api/v1/admin/companies/{id}/platform-vip` | `platform.companies.vip_badge.manage` | تفعيل/إلغاء `IsPlatformVip` (`Verified VIP Badge`) (يُربط لاحقاً بالفوترة) |
| `GET/PUT` | `/api/v1/admin/verification-requirements` | `platform.verification_docs.manage` | تخصيص مستندات التحقق لكل دولة ونوع شركة (`GOEIC`) |
| `GET/POST/PUT/DELETE` | `/api/v1/admin/communities` & `/posts/{id}/moderate` | `platform.communities.*` / `content.*` | إدارة المجتمعات وحذف المحتوى المخالف |
| `GET/POST/PUT` | `/api/v1/admin/campaigns/launch-boost` & `/{id}/activate|pause|stop` | `platform.campaigns.*` | **إدارة حملات `Sponsored / Launch Boost`** (يرفض `Draft`/`Suspended`/`VIP` + يطبق `Anti-Spam` عند تفعيل Push + `AdminAuditLogs`) |
| `GET` | `/api/v1/admin/campaigns/launch-boost/{id}/analytics` | `platform.campaigns.analytics.view` | إحصائيات `Impressions` و`Clicks` و`CTR` وتصدير تقرير للمطور |
| `PATCH` | `/api/v1/admin/settings/antispam` | `platform.campaigns.antispam.manage` | تعديل `DailySponsoredPushLimit` (افتراضي = 1) مع تسجيل في `AdminAuditLogs` |
| `GET/POST` | `/api/v1/admin/monitoring/webhooks/dlq` & `/{id}/replay` | `platform.webhooks_dlq.manage` | مراقبة وإعادة تشغيل الـWebhooks الفاشلة والـJobs وسجل `AdminAuditLogs` |
| `GET` | `/health/live` & `/health/ready` | Internal / Infra | فحص جاهزية API وSQL Server وRedis وStorage |
| `GET/POST` | `/api/v1/admin/support/tickets` و`/{id}` و`/{id}/messages` و`/{id}/solve` | `platform.support.manage` | تذاكر كل الشركات، والرد عليها وقفلها. الرد بيوصل للشركة كإشعار |
| `GET` | `/api/v1/admin/billing/summary` و`/subscriptions` | `platform.billing.view` | أعداد الاشتراكات والدخل لكل شهر، وقائمة المشتركين |
| `GET` | `/api/v1/admin/billing/companies` و`/companies/export` | `platform.billing.view` | كل الشركات بباقتها واستهلاكها في شهر (`month=2026-12-01`)، مع فلتر `type` و`state` (1 مدفوعة، 2 في المهلة، 3 متوقفة، 4 مجانية) و`search`. رسايل كل شهر محفوظة في `bil.TenantAiMonths` |

تنبيهات الباقة (مهمة `billing-notices` كل 15 دقيقة) بتوصل لمالك الشركة في الإشعارات وعلى الموبايل، وكل تنبيه مرة واحدة: قبل الانتهاء بـ7 و3 ويوم، مهلة الدفع، الإيقاف، رجوع شركة التسويق للمجانية، و80% و100% من الموظفين والمشروعات ورسايل الشهر.

### 2.9 الدعم والاستخدام والتقييم
| Method | Endpoint | الصلاحية | الوظيفة والضوابط |
| :--- | :--- | :--- | :--- |
| `GET/POST` | `/api/v1/support/tickets` و`/{id}` و`/{id}/messages` | أي موظف في شركة | تذاكر الشركة وفتح تذكرة والرد. اسم موظف المنصة مابيظهرش للشركة |
| `GET` | `/api/v1/billing/usage` | `billing.manage` | حدود الباقة واللي اتستخدم من رسايل المساعد. المطور من غير باقة شغالة: `worksUntilUtc` آخر ميعاد (المطور الجديد: شهر تجربة من القبول بكل المميزات `state=5`، وبعده 3 أيام؛ أو 3 أيام بعد انتهاء الباقة)، وبعده `isStopped` وأي إضافة جديدة بترجع `409 PLAN_REQUIRED` |
| `PUT` | `/api/v1/chat/conversations/{id}/rating` | `broker_chat.send` | البروكر صاحب المحادثة بيقيّم الردود من 1 لـ5 |
| `GET` | `/api/v1/developer/campaigns` | `projects.view` | إعلانات المطور ومشاهداتها يوم بيوم |
| `GET` | `/api/v1/developer/reach` | `projects.view` | عدد المتابعين، وعدد البروكرز اللي ممكن يشوفوا إعلان |

**مميزات مقفولة حسب الباقة** (المصدر: `PlanFeatures.cs`). الرد `409 PLAN_FEATURE_LOCKED`، والبيانات القديمة بتفضل محفوظة:

| الميزة | مقفولة على | المقفول |
| :--- | :--- | :--- |
| `commissions` | `DEV_STARTER` | كل `/commissions` للمطور |
| `vip_partners` | `DEV_STARTER` | البحث عن شريك وإضافته، ووضع "شركاء VIP بتوعك" لمشروع أو وحدة أو منشور أو ملف. عرض القايمة والمسح مفتوحين |
| `reports` | `DEV_STARTER`، `BRK_FREE` | كل `/reports` |
| `team_supervision` | `BRK_FREE` | `/brokerage/team-activity`، وملخص الفريق في `/brokerage/overview` |
| `custom_permissions` | `BRK_FREE`، `BRK_PRO` | عمل وتعديل الأدوار، واستثناءات صلاحيات موظف |

### 2.10 خطة التحكم (المستند 20)

| Method | المسار | الصلاحية | ملاحظات |
| :--- | :--- | :--- | :--- |
| `GET/PUT` | `/crm/client-rules` | `leads.rules.manage` للتعديل | 90 يوم و24 ساعة افتراضيًا، والمهلة مابتزيدش عن 24 |
| `GET` | `/public/projects/{id}` و`/public/units/{id}` | مفتوح | صفحة لينك الواتساب: من غير كود الوحدة ولا العمولة ولا أرقام المطور. ومعاهم `/cover` للصورة |
| `POST` | `/crm/deals/offers` | `pipeline.leads.create` | البروكر بيقدّم صفقة على عميل مسجله، والمطور بيرد خلال 7 أيام. `409 DEAL_ALREADY_OPEN` أو `UNIT_ALREADY_LOCKED` |
| `GET` | `/marketplace/units` و`/{id}` | `marketplace.view` | `commission` بترجع عمولة شركة القارئ بس، ولمن معاه `pipeline.commissions.view`. تفاصيل الوحدة فيها `extras` (المبنى، النموذج، نظام السداد)، ومش موجود في اللينك العام |
| `POST` | `/crm/clients/move` | `pipeline.clients.move` | بينقل العملاء والصفقات والتذكيرات |
| `GET/POST` | `/crm/leads/{id}/follow-ups`، `/crm/unit-holds` | حسب الشركة | تذكيرات وطلبات حجز |
| `GET` | `/crm/leads/export` | `reports.export` | Excel، وبيتسجل في السجل |
| `GET/PUT/DELETE` | `/crm/targets` | `reports.view` / `team.edit` | بيحسب الصفقات المباعة في الشهر |
| `GET/POST` | `/commissions/records/{id}/objections` | `pipeline.commissions.view` | `409 OBJECTION_ALREADY_OPEN` |
| `POST` | `/commissions/objections/{id}/answer` | `commissions.approve` | مابيغيرش المبلغ |
| `GET` | `/team/company-log` | `audit.company.view` | من غير سجلات الدخول |
| `GET` | `/developer/units/export` | `units.export` | Excel |
| `GET/PUT` | `/developer/price-rule` | `units.view` / `units.price.approve` | `null` يعني من غير حد |
| `POST` | `/developer/units/{id}/price-approvals` | `units.price.edit` | بعد `409 PRICE_NEEDS_APPROVAL` |
| `POST` | `/developer/price-approvals/{id}/decision` | `units.price.approve` | الرفض لازم له سبب |
| — | `/admin/billing/*`، `/admin/companies/{id}/users`، `/admin/companies/{id}/notes`، `/admin/moderation/projects` | `platform.*` | تحكم الأدمن |

كل المسارات قبلها `/api/v1`. حد الخصم بيتطبق على تعديل السعر، والتعديل الجماعي، ورفع الشيت، والعروض، وبيتحسب من أعلى سعر في آخر 30 يوم.
