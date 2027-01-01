# Unit File, Phase 1 (Sheet and Unit Data) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every unit carries its phase, building, model code, place on the floor, street side, direction, outdoor area and full payment terms, filled from the developer's Excel sheet and shown to brokers.

**Architecture:** The ten new values travel as one nested record, `UnitExtras`, through the API, the import and the clients, and are stored as ten nullable columns on `cat.Units`. A request without `extras` keeps what is stored, so phones with the old app cannot erase it. The price sheet reads the new columns with the existing dictionary; no AI is needed.

**Tech Stack:** .NET 10, EF Core 10, SQL Server, FluentValidation, xUnit + Shouldly; React 19, Expo 58, Vitest, Jest.

**Spec:** `docs/superpowers/specs/2026-12-30-unit-3d-offer-design.md`, section 3. Sections 4 to 6 get their own plans.

## Global Constraints

- All new columns are nullable; existing units and old sheets keep working.
- Sheet limits stay 2000 units and 5 MB, one sheet per project.
- An empty payment frequency means monthly. The only values are monthly and quarterly.
- The n8n chat webhook contract does not change (`AiInventoryGatewayService` and `ChatDtos.cs` stay untouched).
- The platform shows payment terms only: no collection, no due dates.
- Money is `decimal(18,2)`. Backend rules: `backend/AGENTS.md`. Client rules: `clients/AGENTS.md`. Every text exists in Arabic and English.
- Work on branch `feat/unit-file`. Commit locally only. Do not add the already modified `.claude/launch.json` or other untracked docs. Commit messages end with the session's attribution line.

## Review Focus

1. A phone with the old app edits a unit and sends no `extras`: the stored values stay (Task 1).
2. A developer uploads the same column layout as before this release: the remembered mapping must still pick up the new columns (Task 2).
3. A new column exists but a cell is empty: the unit keeps its value (Task 2).
4. A deposit is written as `8%`, or Excel shows it as `0.08`: it becomes 8% of the price, not 0.08 pounds (Task 2).
5. A visitor opens a public unit link: building, model and place on the floor are not in the answer, because they identify the unit as its code does (Task 3).

## Names used everywhere

| C# `UnitExtras` / JSON and sheet field | SQL type | Limit |
| :--- | :--- | :--- |
| `Phase` / `phase` | nvarchar(100) | 100 |
| `Building` / `building` | nvarchar(50) | 50 |
| `ModelCode` / `modelCode` | nvarchar(50) | 50 |
| `FloorPosition` / `floorPosition` | nvarchar(50) | 50 |
| `FacesStreet` / `facesStreet` | bit | |
| `Facing` / `facing` | nvarchar(50) | 50 |
| `OutdoorAreaSqm` / `outdoorAreaSqm` | decimal(10,2) | 0 to 1,000,000 |
| `MaintenanceDeposit` / `maintenanceDeposit` | decimal(18,2) | 0 to `MaxPrice` |
| `DeliveryPayment` / `deliveryPayment` | decimal(18,2) | 0 to `MaxPrice` |
| `PaymentFrequency` / `paymentFrequency` | tinyint | Monthly = 1, Quarterly = 2 |

---

### Task 1: Store and edit the new values

**Files:**
- Create: `backend/src/Modules/Catalog/Domain/UnitExtras.cs`
- Modify: `Domain/Unit.cs`, `Persistence/CatalogDbContext.cs`, `Application/CatalogDtos.cs`, `Application/InventoryService.cs` (`ToUnitDto`), all under `backend/src/Modules/Catalog/`
- Create: migration `UnitExtras` in `backend/src/Modules/Catalog/Migrations/`
- Test: `backend/tests/Platform.IntegrationTests/UnitExtrasApiTests.cs`

**Interfaces:**
- Produces:

```csharp
public enum PaymentFrequency : byte { Monthly = 1, Quarterly = 2 }

public sealed record UnitExtras(
    string? Phase = null, string? Building = null, string? ModelCode = null, string? FloorPosition = null,
    bool? FacesStreet = null, string? Facing = null, decimal? OutdoorAreaSqm = null,
    decimal? MaintenanceDeposit = null, decimal? DeliveryPayment = null, PaymentFrequency? PaymentFrequency = null);
```

- `UnitExtras? Extras = null` becomes the last parameter of `UnitDetails`, `CreateUnitRequest`, `UpdateUnitRequest` and `UnitDto`. `Unit` has the ten flat properties with private setters. `Unit.ToDetails()` always returns a non-null `Extras`.

- [ ] **Step 1: Create the branch:** `git switch -c feat/unit-file`

- [ ] **Step 2: Write the failing tests.** The class follows `ListingAndSharingApiTests`: it derives from `CompanyApiTests` with the same class fixture.

```csharp
private static readonly UnitExtras Full = new("Phase 2", "B3", "A", "Left", true, "North", 45.5m, 480_000m, 300_000m, PaymentFrequency.Quarterly);

[Fact] public async Task Unit_ShouldKeepEveryExtra_AfterCreateAndRead()
// create with Extras = Full, GET the unit → Extras.ShouldBe(Full)

[Fact] public async Task Update_WithoutExtras_ShouldKeepThem_AndWithExtrasShouldReplaceThem()
// PUT with Extras omitted → Extras.ShouldBe(Full); PUT with new UnitExtras(Building: "B4") → Extras.ShouldBe(new UnitExtras(Building: "B4"))

[Fact] public async Task Create_WithImpossibleExtras_ShouldBeRefused()
// 400 for each of: Building of 51 letters, MaintenanceDeposit -1, OutdoorAreaSqm -1, PaymentFrequency (PaymentFrequency)9
```

- [ ] **Step 3: Run them:** `dotnet test backend/tests/Platform.IntegrationTests --filter UnitExtrasApiTests`. Expected: a build error, `UnitExtras` does not exist.

- [ ] **Step 4: Implement.** In `Unit.Update`, write the ten properties only when `details.Extras` is not null, with `Text.OrNull` on the texts. Validate `Extras` in `UnitDetailsValidator` with the limits of the table and `IsInEnum`. Map lengths and precisions in `CatalogDbContext`.

- [ ] **Step 5: Add the migration** from `backend/`: `dotnet ef migrations add UnitExtras --context CatalogDbContext --project src/Modules/Catalog --startup-project src/Platform.Api --output-dir Migrations`. Expected: `Up` holds exactly ten `AddColumn` calls on `cat.Units`, all nullable, and `Down` drops them.

- [ ] **Step 6: Run the tests again.** Expected: 3 passed. Then run `dotnet test backend/tests/Platform.SecurityTests --filter CatalogVisibilityRlsTests`. Expected: all passed.

- [ ] **Step 7: Commit:** `feat(catalog): keep the place, model and payment terms of a unit`

---

### Task 2: Read the new columns from the sheet

**Files:**
- Modify: `ColumnMatcher.cs`, `RowParser.cs`, `ImportService.cs` in `backend/src/Modules/Catalog/Application/Import/`
- Test: `backend/tests/Platform.UnitTests/PriceSheetReadingTests.cs`, `backend/tests/Platform.IntegrationTests/UnitExtrasApiTests.cs`

**Interfaces:**
- Consumes: `UnitExtras`, `PaymentFrequency` from Task 1.
- Produces: ten constants in `SheetFields` with the JSON names of the table, `SheetFields.Added` (those ten) and `SheetFields.All` extended by them; `ColumnMatcher.WithAddedFields(IReadOnlyDictionary<string, string> remembered, IReadOnlyList<string> headers) : Dictionary<string, string>`; `ParsedRow` gains `UnitExtras? Extras = null, decimal? MaintenancePercent = null, decimal? DeliveryPercent = null`.

**Column titles** (written after `ColumnMatcher.Normalize`):

| Field | Words |
| :--- | :--- |
| phase | المرحله، phase |
| building | المبني، رقم المبني، مبني، العماره، رقم العماره، عماره، البرج، البلوك، building، building no، bldg، block، tower |
| modelCode | كود النموذج، النموذج، نموذج، model code، unit model، model |
| floorPosition | مكانها في الدور، المكان في الدور، مكان الوحده في الدور، position on floor، floor position |
| facesStreet | علي شارع، علي الشارع، on street، faces street |
| facing | الواجهه، واجهه، الاتجاه، facing، orientation |
| outdoorAreaSqm | مساحه الحديقه، الحديقه، حديقه روف، مساحه الروف، الروف، garden area، garden، roof area، outdoor area |
| maintenanceDeposit | وديعه الصيانه، الصيانه، maintenance deposit، maintenance |
| deliveryPayment | دفعه الاستلام، دفعه التسليم، delivery payment، handover payment |
| paymentFrequency | تكرار القسط، نظام القسط، payment frequency، installment frequency |

Remove `النموذج` and `model` from the type words, and `maintenance`, `الصيانه`, `garden`, `الحديقه` from the ignored words.

- [ ] **Step 1: Write the failing unit tests.**

```csharp
[Fact] public void Match_ShouldKnowTheNewColumns_AndLeaveTheOldOnesAlone()
// headers: كود الوحدة, كود النموذج, نوع الوحدة, المبنى, الدور, مكانها في الدور, المساحة, مساحة الحديقة, السعر, وديعة الصيانة, تكرار القسط, على شارع
// → code, modelCode, type, building, floor, floorPosition, areaSqm, outdoorAreaSqm, price, maintenanceDeposit, paymentFrequency, facesStreet, each to its own header

[Theory] [InlineData("نعم", true)] [InlineData("Yes", true)] [InlineData("1", true)] [InlineData("لا", false)] [InlineData("no", false)] [InlineData("0", false)]
public void Parse_ShouldReadWhetherTheUnitFacesAStreet(string cell, bool expected)

[Theory] [InlineData("شهري", PaymentFrequency.Monthly)] [InlineData("ربع سنوي", PaymentFrequency.Quarterly)] [InlineData("كل 3 شهور", PaymentFrequency.Quarterly)] [InlineData("quarterly", PaymentFrequency.Quarterly)]
public void Parse_ShouldReadTheFrequency(string cell, PaymentFrequency expected)

[Theory] [InlineData("480000", 480000, null)] [InlineData("8%", null, 8)] [InlineData("0.08", null, 8)]
public void Parse_ShouldReadADepositAsAnAmountOrAShare(string cell, int? amount, int? percent)

[Theory] // the error code of a row with one bad cell
[InlineData("facesStreet", "maybe", "STREET_INVALID")] [InlineData("paymentFrequency", "سنوي", "FREQUENCY_UNKNOWN")]
[InlineData("outdoorAreaSqm", "big", "OUTDOOR_AREA_INVALID")] [InlineData("maintenanceDeposit", "120%", "MAINTENANCE_INVALID")]
[InlineData("deliveryPayment", "-5", "DELIVERY_PAYMENT_INVALID")] [InlineData("building", "=1+1", "FORMULA_NOT_ALLOWED")]
public void Parse_ShouldRefuseACellItCannotRead(string field, string cell, string error)

[Fact] public void WithAddedFields_ShouldOnlyFillNewFields_FromColumnsNotInUse()
// remembered {code: "كود الوحدة", type: "النموذج"}, headers [كود الوحدة, النموذج, المبنى, السعر]
// → remembered + building only: "النموذج" is in use, and price was left out by the developer
```

- [ ] **Step 2: Write the failing integration tests** in `UnitExtrasApiTests`, with the upload and confirm helpers of `ListingAndSharingApiTests` (move both to `CompanyApiTests` as `protected static` so there is one copy).

```csharp
[Fact] public async Task Sheet_ShouldFillTheExtras_AndAnEmptyCellShouldKeepThem()
// sheet 1: A-1, price 6,000,000, area 130, building B3, model A, deposit 8%, frequency ربع سنوي
//   → Building "B3", ModelCode "A", MaintenanceDeposit 480_000m, PaymentFrequency Quarterly
// the same sheet again → UnchangedCount 1
// sheet 2: same headers, building empty, model B → Building still "B3", ModelCode "B"

[Fact] public async Task Sheet_WithARememberedOldMapping_ShouldStillReadTheNewColumns()
// remap the first upload without "building" and confirm (this is what an import from before this release looks like);
// upload the same headers again → Mapping["building"] == "المبنى"
```

- [ ] **Step 3: Run both sets.** Expected: build errors for the missing names.

- [ ] **Step 4: Implement.**
  - A share is a cell with `%`, or a plain value above 0 and up to 1. `CompareAsync` turns both shares into amounts the way it already does for the down payment: from the price of the row, else of the unit, rounded to 2 places; without either, the error code of that column.
  - `Merge` takes each extra from the row when it has one, else from the unit.
  - `Changes` lists each extra under its sheet field. `Show` writes a bool as `true` or `false`.
  - `UploadAsync` passes a remembered mapping through `WithAddedFields`. A developer who leaves out a new column will see it suggested again next time; the preview shows it before anything is saved.

- [ ] **Step 5: Run:** `dotnet test backend/tests/Platform.UnitTests --filter PriceSheetReadingTests` and `dotnet test backend/tests/Platform.IntegrationTests --filter "UnitExtrasApiTests|ListingAndSharingApiTests|CatalogApiTests"`. Expected: all passed.

- [ ] **Step 6: Commit:** `feat(import): read the place, model and payment terms from the price sheet`

---

### Task 3: Show the values to brokers, not to visitors

**Files:**
- Modify: `backend/src/Platform.Shared/Contracts/MarketplaceCatalogContracts.cs`, `backend/src/Modules/Catalog/Application/MarketplaceCatalogReader.cs` (`GetUnitDetailAsync`)
- Test: `backend/tests/Platform.IntegrationTests/UnitExtrasApiTests.cs`

**Interfaces:**
- Consumes: the `Unit` properties from Task 1.
- Produces: `MarketplaceUnitExtras`, the same ten names in the same order as `UnitExtras` with `byte? PaymentFrequency`, and `MarketplaceUnitExtras? Extras = null` as the last parameter of `MarketplaceUnitDetail`.

- [ ] **Step 1: Write the failing test.**

```csharp
[Fact] public async Task Broker_ShouldSeeTheExtras_AndAVisitorShouldNot()
// broker GET marketplace unit detail → Extras.Building "B3", ModelCode "A", FacesStreet true, PaymentFrequency 2
// visitor GET /api/v1/public/units/{id}, as raw text → contains none of "building", "modelCode", "floorPosition", "B3"
```

- [ ] **Step 2: Run it.** Expected: build error, `Extras` is missing on `MarketplaceUnitDetail`.
- [ ] **Step 3: Implement** by filling `Extras` in the existing projection. `PublicUnitDto` stays as it is.
- [ ] **Step 4: Run:** `dotnet test backend/tests/Platform.IntegrationTests --filter "UnitExtrasApiTests|MarketplaceApiTests|ChatAndAiWebhookTests"`. Expected: all passed.
- [ ] **Step 5: Commit:** `feat(marketplace): show brokers where a unit is and how it is paid`

---

### Task 4: The website

**Files:**
- Modify in `clients/packages/core/src/`: `catalog.ts`, `marketplace.ts`, `copy/catalog.ts`
- Create: `clients/packages/core/src/unitExtras.ts` (exported from `index.ts`)
- Modify in `clients/apps/web/src/`: `developer/UnitForm.tsx`, `developer/ImportReviewSection.tsx`, `developer/sheetTemplate.ts`, `marketplace/MarketplaceUnitPage.tsx`, `sample/sheet.ts`, `sample/installSampleServer.ts`, `sample/marketplace.ts`, `sample/seed.ts`
- Test: `clients/packages/core/src/unitExtras.test.ts`, `clients/apps/web/src/developer/unitExtras.test.tsx`

**Interfaces:**
- Consumes: the JSON names of the table.
- Produces:

```ts
export const PaymentFrequency = { Monthly: 1, Quarterly: 2 } as const;
export interface UnitExtras { phase: string | null; building: string | null; modelCode: string | null; floorPosition: string | null; facesStreet: boolean | null; facing: string | null; outdoorAreaSqm: number | null; maintenanceDeposit: number | null; deliveryPayment: number | null; paymentFrequency: number | null }
/** The filled values with their labels, in the order of the table. Both apps show them the same way. */
export function unitExtraFacts(extras: UnitExtras | null | undefined, locale: Locale): { label: string; value: string }[]
```

- `UnitInput.extras?: UnitExtras | null`, `MarketplaceUnitDetail.extras?: UnitExtras | null`, and `IMPORT_FIELDS` with the ten new fields.
- `catalogCopy[locale].extras`: a label for each field, plus `yes`, `no`, `notSet`, `monthly`, `quarterly`.

**Copy:**

| Field | Arabic | English |
| :--- | :--- | :--- |
| phase | المرحلة | Phase |
| building | المبنى | Building |
| modelCode | كود النموذج | Model code |
| floorPosition | مكانها في الدور | Place on the floor |
| facesStreet | على شارع | On a street |
| facing | الواجهة | Facing |
| outdoorAreaSqm | مساحة الحديقة أو الروف | Garden or roof area |
| maintenanceDeposit | وديعة الصيانة | Maintenance deposit |
| deliveryPayment | دفعة الاستلام | Payment on delivery |
| paymentFrequency | تكرار القسط | Installments are paid |

Values: نعم/Yes, لا/No, مش محدد/Not set, شهري/Monthly, ربع سنوي/Quarterly. Add a text in both languages for the five new error codes of Task 2.

- [ ] **Step 1: Write the failing tests.**

```ts
// core
it('lists only the filled values, and keeps "No" and zero') // {building:'B3', facesStreet:false, maintenanceDeposit:0, rest null} → 3 facts, facesStreet value 'No'
it('returns nothing for a unit without extras') // null and undefined → []
// web
it('sends the extras of the unit form') // type building "B3", choose Quarterly → onSubmit input.extras matches {building:'B3', paymentFrequency:2, facesStreet:null}
it('shows a broker where the unit is') // unit page with extras → "Building" and "B3" are on the page
it('shows a yes or no and a frequency of a sheet row in words') // changes facesStreet 'true', paymentFrequency '2' → "Yes", "Quarterly"
it('puts every import field in the sheet template') // the header row has IMPORT_FIELDS.length columns in both languages
```

- [ ] **Step 2: Run:** `npx vitest run unitExtras` in `clients`. Expected: failures on the missing module and labels.
- [ ] **Step 3: Implement.** The form gets two groups under headings, «مكان الوحدة / Place» and «نظام السداد / Payment»; the down payment and years move into the second. The unit page shows `unitExtraFacts` as `Pairs` under the existing facts. Export `templateRows(locale)` from `sheetTemplate.ts` for the test. The sample row is `A-101`, model `A`, building `3`, quarterly, deposit `8%`. Three sample units get extras, so the public demo shows them.
- [ ] **Step 4: Run:** `npm run typecheck`, `npm run lint`, then `npx vitest run` in `clients`. Expected: no errors, all passed.
- [ ] **Step 5: Look at it** in the browser with the `web-sample` server at 375, 768 and 1440 px, in Arabic and English: the unit form, the import preview and the broker's unit page. Expected: no sideways scroll, no cut text.
- [ ] **Step 6: Commit:** `feat(web): the full unit file in the form, the sheet and the broker's page`

---

### Task 5: The phone app, documents and the full check

**Files:**
- Modify in `clients/apps/mobile/src/app/`: `unit-form.tsx`, `unit/[id].tsx`, `marketplace/unit/[id].tsx`
- Modify: `docs/08-sql-server-erd-and-schema.md`, `docs/09-api-documentation.md`, `docs/20-control-upgrade-plan.md`
- Test: `clients/apps/mobile/test/unitExtras.test.tsx`

**Interfaces:**
- Consumes: `UnitExtras`, `unitExtraFacts`, `catalogCopy[locale].extras` from Task 4.

- [ ] **Step 1: Write the failing tests.**

```tsx
it('saves the extras of a unit') // open the form of a unit with building B3, change the model to "A", save → PUT body extras has building 'B3' and modelCode 'A'
it('shows a broker where the unit is') // marketplace unit with extras → "Building" and "B3"
```

- [ ] **Step 2: Run:** `npx jest unitExtras` in `clients/apps/mobile`. Expected: 2 failed.
- [ ] **Step 3: Implement.** Yes/no and frequency use `options` with an empty first choice (`notSet`), because `InputForm` picks the first option by default. Both detail screens add `unitExtraFacts` to `Facts`.
- [ ] **Step 4: Run** `npx jest` in the mobile app. Expected: all passed.
- [ ] **Step 5: Update the documents:** the ten columns, the `extras` object with "left out means unchanged", and the list of sheet columns for developers in Arabic.
- [ ] **Step 6: Full check:** `dotnet build backend/RealEstatePlatform.sln` (0 warnings), the three backend test projects, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` in `clients`, then `npm run test:e2e` for the website and the phone app. Report every failure as it is.
- [ ] **Step 7: Commit:** `feat(mobile): the full unit file; docs for the new sheet columns`

## Not in this phase

3D files and matching (phase 2), the Offer (phase 3), the viewer (phase 4), and new columns in the Excel export of units. Nothing is pushed or deployed: the migration reaches the trial server only when the owner asks for a deployment.
