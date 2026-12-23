# مصفوفة الصلاحيات وصانع الأدوار المرن (Phase 2 — Permissions & RBAC/PBAC Matrix)
# منصة التعاون والتواصل وإدارة الأعمال العقارية (Web + Mobile)

> **معرّف الوثيقة:** `DOC-05` | **المرحلة:** `Phase 2 — Requirements Engineering`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **المبدأ الأمني الحاكم:** جميع قرارات الصلاحيات تُحسم حصراً في **الـBackend (`ASP.NET Core Policy Evaluator`)**؛ أما الويب والموبايل فوظيفتهما إخفاء/تعطيل الأزرار لتحسين تجربة الاستخدام فقط، ولا يُعتد بالواجهة أمنياً إطلاقاً.

---

## 1. نموذج التقييم المرن للصلاحيات (RBAC + Permission Builder Architecture)

لا يعتمد النظام على أدوار جامدة، بل على **محرك صلاحيات ثنائي البعد** لكل من `Developer` و`Brokerage` و`Platform Administration`:

1. **مفاتيح الصلاحيات الذرية (`Permission Keys`):** بصيغة `<module>.<action>` تغطي الأفعال الثمانية المطلوبة (`view`, `create`, `edit`, `delete`, `approve`, `reject`, `export`, `manage`) بالإضافة إلى صلاحيات متخصصة للمميزات الاستراتيجية.
2. **نطاق البيانات (`Data Scope`)** حيث ينطبق (مثل الـLeads والصفقات والمحادثات ونشاط الفريق):
   * `Own`: يرى/يدير سجلاته هو فقط.
   * `Team`: يرى/يدير سجلات فريقه المعيّن له.
   * `Company`: يرى/يدير كامل سجلات شركته.
3. **معادلة الصلاحيات الفعلية للمستخدم (`Effective Permissions`):**
   $$\text{Effective}(u) = \Big(\bigcup_{r \in \text{Roles}(u)} \text{Permissions}(r) \;\cup\; \text{UserGrantedOverrides}(u)\Big) \;\setminus\; \text{UserDeniedOverrides}(u)$$
4. **قواعد الحماية الإلزامية في الـBackend:**
   * **منع تصعيد الصلاحيات (`Anti-Privilege Escalation` — `BR-04`):** لأي مستخدم $A$ يمنح صلاحية $p$ لدور أو مستخدم $B$: يجب أن يتحقق الشرط $p \in \text{Effective}(A)$، وإلا يُرفض الطلب بـ`403 Forbidden` ويُسجل في `AuditLogs`.
   * **حماية آخر مالك (`Last Owner Protection`):** يُمنع حذف أو تعطيل أو سحب دور `Company Owner` (أو `Super Admin` للمنصة) إذا كان آخر حساب نشط يحمل هذا الدور.
   * **الإبطال الفوري عبر المنصتين:** أي تغيير حرج في الصلاحيات أو تعطيل/حذف موظف يُبطل جلسات الويب والموبايل (`TokenSecurityStamp` + `Redis Revocation`) ويقطع اتصال `SignalR` فوراً.

---

## 2. دليل مفاتيح الصلاحيات الكامل (Master Permission Keys Catalog)

| النطاق | الموديول | مفاتيح الصلاحيات المعتمدة (`Permission Keys`) |
| :--- | :--- | :--- |
| **مشترك للشركات** | `company` | `company.profile.view`, `company.profile.edit` |
| **مشترك للشركات** | `team` | `team.view`, `team.invite`, `team.edit`, `team.deactivate`, `team.delete`, `team.activity.view` |
| **مشترك للشركات** | `roles` | `roles.view`, `roles.create`, `roles.edit`, `roles.delete`, `roles.assign_permissions` |
| **مشترك للشركات** | `reports` | `reports.view`, `reports.export` |
| **مشترك للشركات** | `audit` | `audit.company.view` |
| **مشترك للشركات** | `billing` | `billing.manage` (الدفع وسجل المدفوعات؛ المالك معاه الصلاحية دايمًا) |
| **المطور (`Developer`)** | `projects` | `projects.view`, `projects.create`, `projects.edit`, `projects.delete`, `projects.publish` |
| **المطور (`Developer`)** | `units` | `units.view`, `units.create`, `units.edit`, `units.delete`, `units.price.edit`, `units.price.approve`, `units.status.edit`, `units.offers.manage`, `units.import_ai`, `units.export` |
| **المطور (`Developer`)** | `visibility` | `visibility.manage_mode`, `visibility.vip_partners.manage`, `visibility.early_access.toggle` |
| **المطور (`Developer`)** | `posts` | `posts.view`, `posts.create`, `posts.edit`, `posts.delete`, `posts.publish`, `posts.whatsapp_broadcast` |
| **المطور (`Developer`)** | `leads` | `leads.view` (`Own/Team/Company`), `leads.create`, `leads.edit`, `leads.delete`, `leads.approve`, `leads.reject`, `leads.request_update`, `leads.assign`, `leads.internal_notes.manage` |
| **المطور (`Developer`)** | `deals` | `deals.view` (`Own/Team/Company`), `deals.create`, `deals.edit`, `deals.delete`, `deals.status.manage`, `deals.documents.manage` |
| **المطور (`Developer`)** | `commissions` | `commissions.view`, `commissions.plans.manage`, `commissions.records.create`, `commissions.approve`, `commissions.payments.manage`, `commissions.export` |
| **المطور (`Developer`)** | `chat` | `chat.view` (`Own/Team/Company`), `chat.takeover`, `chat.reply`, `chat.handback`, `chat.close`, `chat.agent_settings.manage` |
| **المطور (`Developer`)** | `knowledge` | `knowledge.view`, `knowledge.create`, `knowledge.edit`, `knowledge.delete`, `knowledge.ai_sources.manage` |
| **شركة التسويق (`Brokerage`)** | `marketplace` | `marketplace.view`, `marketplace.follow.manage`, `marketplace.saved.manage`, `marketplace.share_card` |
| **شركة التسويق (`Brokerage`)** | `broker_chat` | `broker_chat.view` (`Own/Team/Company`), `broker_chat.send` |
| **شركة التسويق (`Brokerage`)** | `pipeline` | `pipeline.leads.view` (`Own/Team/Company`), `pipeline.leads.create`, `pipeline.leads.edit_allowed`, `pipeline.leads.notes.add`, `pipeline.deals.view` (`Own/Team/Company`), `pipeline.commissions.view` (`Own/Company`) |
| **إدارة المنصة (`Platform`)** | `platform.companies` | `platform.companies.view`, `platform.companies.verify`, `platform.companies.approve`, `platform.companies.reject`, `platform.companies.suspend`, `platform.companies.vip_badge.manage`, `platform.verification_docs.manage` |
| **إدارة المنصة (`Platform`)** | `platform.communities` | `platform.communities.view`, `platform.communities.create`, `platform.communities.edit`, `platform.communities.delete`, `platform.communities.pin` |
| **إدارة المنصة (`Platform`)** | `platform.content` | `platform.posts.view`, `platform.posts.moderate_delete`, `platform.announcements.manage` |
| **إدارة المنصة (`Platform`)** | `platform.campaigns` | `platform.campaigns.view`, `platform.campaigns.create`, `platform.campaigns.edit`, `platform.campaigns.activate_stop`, `platform.campaigns.analytics.view`, `platform.campaigns.antispam.manage` |
| **إدارة المنصة (`Platform`)** | `platform.users` | `platform.users.view`, `platform.users.manage`, `platform.roles.manage` |
| **إدارة المنصة (`Platform`)** | `platform.system` | `platform.analytics.view`, `platform.settings.manage`, `platform.webhooks_dlq.manage`, `platform.jobs.view`, `platform.logs.view`, `platform.audit.view` |
| **إدارة المنصة (`Platform`)** | `platform.support`, `platform.billing` | `platform.support.manage` (الرد على تذاكر الدعم)، `platform.billing.view` (متابعة الاشتراكات والأسعار) |

---

### صلاحيات خطة التحكم (المستند 20)

| الصلاحية | لمين | بتعمل إيه |
| :--- | :--- | :--- |
| `leads.rules.manage` | المطور | مدة حماية العميل ومهلة الرد |
| `units.price.approve` | المطور | الموافقة على تخفيض أكبر من الحد، وتحديد الحد |
| `pipeline.clients.move` | شركة التسويق | نقل عملاء موظف لموظف |
| `platform.billing.manage` | إدارة المنصة | الأسعار والباقات وأكواد الخصم |
| `platform.projects.hide` | إدارة المنصة | إخفاء مشروع مخالف. مابتغيرش سعر ولا وحدة ولا عمولة |

## 3. مصفوفة الأدوار الابتدائية لشركة التطوير العقاري (`Developer Company` — 9 أدوار قابلة للتخصيص)

*(الرموز: `✅` كامل الصلاحية في الموديول | `👁️` عرض فقط | `⚙️` صلاحيات محددة موضحة | `—` غير مصرح)*

| الموديول / الصلاحية | Company Owner | Company Admin | Sales Director | Sales Manager | Sales Agent | Marketing Manager | Content Manager | Customer Support | Finance / Comm. Mgr |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Company Profile** | ✅ | ✅ | 👁️ | 👁️ | 👁️ | ✅ | ⚙️ Edit | 👁️ | 👁️ |
| **Team & Permission Builder** | ✅ | ✅ *(دون Owner)* | 👁️ | 👁️ | — | — | — | — | — |
| **Projects Management** | ✅ | ✅ | ✅ | 👁️ | 👁️ | ⚙️ View/Edit | ⚙️ Media | 👁️ | 👁️ |
| **Units & Price/Status** | ✅ | ✅ | ✅ | ⚙️ Edit/Status | 👁️ | 👁️ | 👁️ | 👁️ | 👁️ |
| **Smart AI Excel Import** | ✅ | ✅ | ✅ | ⚙️ | — | — | — | — | — |
| **Dual VIP (`My VIP` & `Early Access`)** | ✅ | ✅ | ✅ | ⚙️ Toggle | — | ⚙️ Early Access | — | — | — |
| **Posts & WhatsApp Broadcaster** | ✅ | ✅ | ✅ | ⚙️ Broadcast | — | ✅ | ✅ | — | — |
| **Leads (CIL) & Internal Notes** | ✅ `Company` | ✅ `Company` | ✅ `Company` | ✅ `Team` | ⚙️ `Own` | 👁️ | — | ⚙️ `Company` *(مراجعة/رد)* | 👁️ |
| **Deals Lifecycle** | ✅ `Company` | ✅ `Company` | ✅ `Company` | ✅ `Team` | ⚙️ `Own` | — | — | 👁️ | 👁️ |
| **Commissions & Payments** | ✅ | ✅ | 👁️ | 👁️ | — | — | — | — | ✅ |
| **Live Chat & Human Takeover** | ✅ `Company` | ✅ `Company` | ✅ `Company` | ✅ `Team` | ⚙️ `Own` | 👁️ | — | ✅ `Company` | — |
| **Knowledge Center & AI Sources** | ✅ | ✅ | ✅ | 👁️ | 👁️ | ✅ | ✅ | 👁️ | — |
| **Reports & Export** | ✅ | ✅ | ✅ | ⚙️ `Team` | — | ⚙️ Marketing | — | ⚙️ Chat | ⚙️ Finance |
| **Company Audit Logs** | 👁️ | 👁️ | — | — | — | — | — | — | 👁️ Comm. |

---

## 4. مصفوفة الأدوار الابتدائية لشركة التسويق العقاري (`Brokerage Company` — 7 أدوار قابلة للتخصيص)

| الموديول / الصلاحية | Company Owner | Company Admin | Sales Manager | Team Leader | Senior Broker | Broker | Sales Agent |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Brokerage Profile** | ✅ | ✅ | 👁️ | 👁️ | 👁️ | 👁️ | 👁️ |
| **Team & Permission Builder** | ✅ | ✅ *(دون Owner)* | 👁️ | 👁️ `Team` | — | — | — |
| **Marketplace, Search, Follow, Saved** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Share Unit Card to Client** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Chat with Developer AI / Human** | ✅ `Company` | ✅ `Company` | 👁️ `Company` + Send | 👁️ `Team` + Send | ✅ `Own` | ✅ `Own` | ✅ `Own` |
| **Register Leads (CIL) & Pipeline** | ✅ `Company` | ✅ `Company` | ✅ `Company` | ✅ `Team` | ✅ `Own` | ✅ `Own` | ✅ `Own` |
| **Deals Pipeline View** | 👁️ `Company` | 👁️ `Company` | 👁️ `Company` | 👁️ `Team` | 👁️ `Own` | 👁️ `Own` | 👁️ `Own` |
| **Commissions View *(بإذن المطور)*** | 👁️ `Company` | 👁️ `Company` | 👁️ `Company` | 👁️ `Team` | 👁️ `Own` | 👁️ `Own` | — |
| **Team Activity & Reports / Export** | ✅ `Company` | ✅ `Company` | ✅ `Company` | ⚙️ `Team` *(بدون Export)* | — | — | — |
| **Company Audit Logs** | 👁️ | 👁️ | — | — | — | — | — |

---

## 5. مصفوفة أدوار إدارة المنصة (`Platform Administration` — 6 أدوار قابلة للتخصيص) + قيد الحياد التجاري

| الموديول / الصلاحية | Super Admin | Platform Admin | Company Verification Admin | Community Manager | Content Moderator | Support Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Companies Verification (Approve/Reject/Suspend)** | ✅ | ✅ | ✅ | 👁️ | 👁️ | 👁️ |
| **Verification Docs Rules (`GOEIC`, etc.)** | ✅ | ✅ | ⚙️ View/Suggest | — | — | — |
| **Platform VIP Flag (`IsPlatformVip`)** | ✅ | ✅ | — | — | — | — |
| **Communities Management & Pinning** | ✅ | ✅ | — | ✅ | ⚙️ Pin/Hide | 👁️ |
| **Content Moderation & Announcements** | ✅ | ✅ | — | ✅ | ✅ | 👁️ |
| **Sponsored / Launch Boost Campaigns** | ✅ | ✅ | — | ⚙️ View/Pin | — | 👁️ |
| **Anti-Spam Daily Limit Setting** | ✅ | ✅ | — | — | — | — |
| **Platform Users & Admin Roles** | ✅ | ⚙️ *(دون Super Admin)* | — | — | — | — |
| **Platform Analytics** | ✅ | ✅ | 👁️ Onboarding | 👁️ Communities | 👁️ Moderation | 👁️ Health |
| **Logs, Failed Webhooks / DLQ, Jobs** | ✅ | ✅ | — | — | — | ✅ *(تشخيص + Replay)* |
| **Support Tickets** | ✅ | ✅ | — | — | — | ✅ |
| **Subscriptions & Prices (View)** | ✅ | ✅ | — | — | — | — |
| **Admin Audit Logs (قراءة فقط)** | 👁️ | 👁️ | — | — | — | 👁️ |

### جدول الصلاحيات المحظورة برمجياً على إدارة المنصة (`Hard-Denied Commercial Neutrality Guard` — `BR-06`)

> [!CAUTION]
> **القيد المعماري الصارم:** حتى `Platform Super Admin` **لا يمتلك** ولا يمكن منحه أيّاً من الصلاحيات التالية، وأي Endpoint يخص هذه العمليات يرفض `ActorType = PlatformAdmin` تلقائياً بـ`403 Forbidden`:
> * ❌ تحديد أو تعديل مالك الـ`Lead` (`CIL`) أو قبوله/رفضه نيابة عن المطور.
> * ❌ تعديل حالة أو قيمة أو مستندات أي `Deal` خاصة بشركة.
> * ❌ إنشاء أو تعديل أو اعتماد أو إلغاء أي قاعدة `Commission` أو سجل صرف لشركة.
> * ❌ تعديل أسعار الوحدات أو حالتها التجارية (`Available/Reserved/Sold`) أو قائمة `DeveloperPrivateVipPartners` بالنيابة عن المطور.
> * ❌ تعديل أو حذف أي سجل داخل `AuditLogs` أو `AdminAuditLogs`.
> * ⚠️ أي وصول إداري استثنائي لملفات خاصة (مثل مراجعة مستند تحقق أو فحص شكوى محتوى) يجب أن يكون مقيداً بالصلاحية ومبرراً ومُسجلاً فوراً في `AdminAuditLogs`.
