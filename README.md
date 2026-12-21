# YallaBroker — Real Estate B2B Collaboration SaaS Platform

> **منصة التعاون والتواصل وإدارة الأعمال بين شركات التطوير العقاري وشركات التسويق العقاري (Web + Mobile + .NET 10 LTS + Microsoft SQL Server 2022 RLS)**

---

## 🌐 رابط العرض التفاعلي المباشر للشركاء (Live Demo on GitHub Pages)

- **الرابط المباشر:** **`https://mbsharaf.github.io/yallaBroker/`** *(بعد تفعيل GitHub Pages -> Source: GitHub Actions من إعدادات الريبو)*
- **لوحة متابعة التقدم الحيّة:** `https://mbsharaf.github.io/yallaBroker/#/progress`
- **ملاحظة مهمة حول البيانات التجريبية:** يحتوي رابط GitHub Pages فقط على **بيانات تجريبية مؤقتة تعمل داخل المتصفح** (`VITE_GITHUB_DEMO=true`) لعرض الشاشات والاختبار مع الشركاء (بوابة المطور، شركة التسويق VIP، إدارة المنصة، وتقدم المراحل). أما البناء الإنتاجي الحقيقي (`npm run build`) فخالٍ تماماً **0%** من أي بيانات تجريبية، ويمكن حذف مجلد `clients/apps/web/src/demo/` وملف `.github/workflows/github-pages-demo.yml` بالكامل عند الرفع على السيرفر الإنتاجي.

---

## 📊 التقدم الفعلي للمشروع: **47.4% (9 / 19 مرحلة مكتملة 100%)**

| المراحل | الوصف | الحالة | النسبة |
| :--- | :--- | :---: | :---: |
| **Phases 0–3** | دراسة السوق والتسعير (0% عمولة)، PRD، مصفوفة الصلاحيات (95+)، المعمارية، SQL Server ERD، وعقود AI Webhooks | ✅ مكتمل | 100% |
| **Phase 4** | نظام التصميم (`Base UI` + `GSAP` + الهوية الزمردية الزجاجية + عربي RTL / إنجليزي LTR) على الويب والموبايل | ✅ مكتمل | 100% |
| **Phase 5** | البنية التحتية (`.NET 10 LTS` + `SQL Server 2022 RLS` + `Docker: SQL Server 2022 + Redis 7 + RustFS S3` + `Hangfire`) | ✅ مكتمل | 100% |
| **Phase 6** | الهوية والأمان (`Dual Auth`، `MFA`، تسجيل الشركات فقط، `GOEIC KYC`، تخزين S3 مع فحص `Magic Bytes`) | ✅ مكتمل | 100% |
| **Phase 7** | إدارة الفرق وباني الصلاحيات المخصص (`Permission Builder`، منع التصعيد، والطرد الفوري للجلسات) | ✅ مكتمل | 100% |
| **Phase 8** | **مساحة عمل المطور كاملة (الجزء 1 + الجزء 2):** المشاريع، الوحدات، `ROWVERSION`، استيراد `Excel/CSV` الذكي (`Preview & Diff` + حفظ ذري)، نظام `Dual VIP` بـ`SQL Server RLS`، الإطلاق المبكر التلقائي، بث واتساب، الصور والبروشورات، المنشورات، العروض الخاصة، التعديل الجماعي، وتخصيص الصلاحيات لشركات محددة | ✅ مكتمل | 100% |
| **Phase 9** | السوق العقاري العام (`Marketplace`)، المجتمعات، البحث المتقدم، وحملات `Launch Boost` | ⏭️ المرحلة القادمة | 0% |
| **Phases 10–18** | المتابعة والإشعارات (`SignalR`)، لوحة الوسيط، شات الـAI المعزول + `Human Takeover`، الـLeads (`CIL`) والصفقات، العمولات، مركز المعرفة، إدارة المنصة، الاختبارات النهائية والإطلاق | ⬜ مخطط لها | 0% |

---

## ✅ نتائج الاختبارات الفعلية الأخيرة (`100% Passed`)

- **Backend (`.NET 10 LTS` + Docker `SQL Server 2022` + Docker `RustFS S3`):** **101 / 101 Passed** (`Unit: 24`, `Integration + S3 + SQL Server: 52`, `Security + SQL Server 2022 RLS: 25`) — صفر تحذيرات وصفر ثغرات NuGet.
- **Clients (`@yallabroker/core` + `ui` + `web` + `mobile`):** **38 / 38 Passed** + `typecheck` و`eslint` بصفر أخطاء + نجاح بناء الإنتاج وبناء GitHub Pages Demo.

---

## 🗂️ هيكل المستودع

- `backend/` — Modular Monolith (`.NET 10 LTS`, `EF Core 10`, `SQL Server 2022 RLS`, `Hangfire`, `xUnit + Shouldly + Testcontainers.MsSql`)
- `clients/` — Shared Monorepo (`packages/core`, `packages/ui`, `apps/web` React 19 + Tailwind + Base UI + GSAP, `apps/mobile` Expo Router React Native)
- `infra/` — `docker-compose.yml` (`SQL Server 2022` + `Redis 7` + `RustFS S3`) وسكربتات التشغيل
- `docs/` — [فهرس الوثائق الكامل](./docs/README.md) والخطة الرئيسية [MASTER_PROJECT_PLAN.md](./docs/MASTER_PROJECT_PLAN.md)
