# المرحلة 2: رفع الـ 3D والصور والمطابقة والماستر بلان

> **موقوفة (31 ديسمبر 2026):** اتكتبت على أساس ملفات GLB، والمالك صحّح إن الموجود Excel و PDF. ماتتنفذش. القسم 4 في التصميم هو المرجع، والخطة الجديدة تتكتب بعد تجربة دقة القراءة.

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. كل خطوة سلوك ليها اختبار يفشل الأول.

**الهدف:** المطور يرفع كل ملفات المشروع مرة واحدة، وكل ملف يروح لنموذجه أو وحدته بالاسم، ويحدد مكان كل مبنى على الماستر بلان. البروكر يشوف رسم وصور النموذج ومكان المبنى في صفحة الوحدة.

**المرجع:** `docs/superpowers/specs/2026-12-30-unit-3d-offer-design.md` قسم 4 و8. **الفرع:** `feat/unit-media` من `feat/unit-file`.

**الطريقة:** المطابقة كود عادي في `packages/core` (من غير AI)، فالنتيجة تظهر قبل الرفع. السيرفر بيستخدم مسار الرفع الموجود (`presign` ثم `attach`) ويتأكد من كل ملف بنفسه.

## قواعد عامة

- المجسم: `model/gltf-binary` بس، أول البايتات `glTF`، الإصدار 2، الطول المكتوب جواه = حجم الملف، وأقصى حجم 15 ميجا. الـ 3D مايتقبلش في ملفات الديلز ولا التوثيق ولا الشات.
- ملفات النموذج مالكها نوع جديد `UnitModel = 5` (المالك هو المشروع + كود النموذج). كده مابتظهرش في أي مكان قديم بيعرض ملفات المشروع.
- البروكر يستلم ملفات النموذج من صفحة وحدة مسموح له يشوفها بس. اللينك العام مايتغيرش: لا مجسم ولا ماستر بلان ولا كود.
- ملف الوحدة يغلب ملف النموذج في نفس النوع (مجسم أو رسم).
- التطبيقات القديمة تفضل شغالة: كل حقل جديد اختياري.
- مفيش حقل بيمسح بيانات: مسح الماستر بلان بيمسح علاماته لأنها متخزنة عليه.

## أكتر 5 حالات ممكن تأذي المستخدم (كل واحدة ليها اختبار)

1. كودين شبه بعض (`A1` و`A11`، `A-1` و`A1`): مايتربطش لوحده غير التطابق الكامل، والباقي اقتراح.
2. اسم الملف بيطابق نموذج ووحدة مع بعض: اقتراح يستنى تأكيد.
3. رفع نفس الملف تاني بعد تعديله: يستبدل القديم، مايتكررش.
4. مجسم صوره بره الملف، أو ملف مقصوص، أو أكبر من 15 ميجا: رسالة واضحة قبل الرفع.
5. ملف واحد يفشل وسط 50: الباقي يكمل، والفاشل يفضل في القايمة بسببه.

## Task 1: السيرفر يستقبل الـ 3D وملفات النموذج

**ملفات:** `Platform.Shared/Contracts/StorageContracts.cs`، `Catalog/Domain/{CatalogAsset,MatchKey}.cs`، `Catalog/Application/{CatalogDtos,CatalogErrors,CatalogAssetService}.cs`، `CatalogDbContext.cs`، `CatalogRlsScripts.cs` + migration `UnitModelFiles`، `CatalogEndpoints.cs`، `LocalStorageEndpoints.cs`.

- `CatalogAssetOwnerKind.UnitModel = 5`، `CatalogAssetRole.Model3D = 8`، `MasterPlan = 9`.
- أعمدة على `cat.CatalogAssets`: `ModelCode nvarchar(50) null`، `PinsJson nvarchar(max) null`.
- `MatchKey.Of(string?) -> string`: NFKC، حروف صغيرة، أرقام عربي لإنجليزي، أ/إ/آ=ا، ة=ه، ى=ي، وأي فواصل = `-` واحدة.
- `AttachAssetRequest(..., string? ModelCode = null, bool Replace = false)` و`PresignAssetRequest(..., string? ModelCode = null)`.
- مجسم واحد لكل هدف، وماستر بلان واحد لكل مشروع: الجديد يشيل القديم. `Replace` يشيل اللي بنفس الاسم على نفس الهدف.
- `GET /developer/projects/{id}/files -> ProjectFilesDto(Units[{Id, Code, ModelCode, Building}], Files[CatalogAssetDto])` من غير حد الـ 1000 وحدة.
- `PUT /developer/assets/{id}/pins` بـ `[{Building, X, Y}]`، من 0 لـ 1، على الماستر بلان بس، وأقصى حاجة 200.
- قاعدة العزل: `fn_CatalogAsset` تعامل النوع 5 زي ملف المشروع. السياسة بتتعدل مش بتتشال، فالعزل مابيقفش.

**اختبارات:** `UnitMediaApiTests` (رفع مجسم للنموذج، ملف مزيف أو مقصوص مرفوض، مجسم في مكان صورة مرفوض، الديل مايقبلش مجسم، الاستبدال، العلامات وحدودها، شركة تانية = 404)، `CatalogVisibilityRlsTests` (ملف نموذج لمشروع مسموح ومشروع مقفول)، `MatchKeyTests`.

## Task 2: البروكر يستلم ملفات النموذج والماستر بلان

**ملفات:** `MarketplaceCatalogReader.cs`، `MarketplaceCatalogContracts.cs`، `PublicListing.cs`.

- `MarketplaceUnitDetail(..., MarketplaceMasterPlan? MasterPlan = null)`، `MarketplaceMasterPlan(string Url, decimal? X, decimal? Y)`.
- صورة كارت المشاركة تتاخد من صورة، مش من مجسم.
- **اختبارات:** النموذج يظهر، ملف الوحدة يغلبه، وحدة VIP ماتظهرش ولا ملفاتها، اللينك العام مايتغيرش.

## Task 3: المطابقة والموقع

**ملفات:** `packages/core/src/{unitMedia,catalog,marketplace}.ts`، `copy/unitMedia.ts`، الموقع `developer/{ProjectFilesSection,MasterPlanCard}.tsx`، `marketplace/MasterPlanFigure.tsx`، `MarketplaceUnitPage.tsx`، `MarketplaceProjectPage.tsx`، `ProjectPage.tsx`، والسيرفر التجريبي.

- `matchFile(name, units) -> { kind: 'matched' | 'suggested' | 'none' | 'type', target? }`، `checkGlb(blob) -> 'broken' | 'external' | 'size' | null`، `coverage(files)`.
- الشاشة: اختار ملفات ← قايمة بالنتيجة ← تأكيد الاقتراحات أو اختيار النموذج ← رفع 3 مع بعض ← «كام وحدة ليها مجسم ومين ناقص».
- الماستر بلان: اختار المبنى، اضغط مكانه، يتحفظ.
- **اختبارات:** `unitMedia.test.ts` في core و`unitMedia.test.tsx` في الموقع.

## Task 4: الموبايل والشرح

- صفحة الوحدة للبروكر: الماستر بلان بعلامة المبنى. ملفات الـ 3D ماتظهرش كملف غريب في صفحة المشروع.
- `docs/08`، `docs/09`، `docs/20`: أسماء الملفات وتعليمات تصدير GLB للمطورين.

## النهاية

مراجعة مستقلة واحدة، ثم إصلاح، ثم الاختبارات كلها بحمل خفيف (3 عمليات بس، والمستعرض لوحده).
