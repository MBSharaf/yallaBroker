import {
  CommissionCalculationType,
  CommissionPaymentMethod,
  CommissionStatus,
  CompanyType,
  DealStatus,
  LeadStatus,
  NO_EXTRAS,
  PaymentFrequency,
  ProjectStatus,
  ProjectType,
  UnitStatus,
  VisibilityMode,
  type CommissionRecordDetail,
  type CommissionStatusValue,
  type DealDetail,
  type DealStatusValue,
  type LeadDetail,
  type LeadStatusValue,
  type Project,
  type Unit,
} from '@yallabroker/core';

/** Sample companies, buildings and clients. The company names and the people in them are made up. */

const HOUR = 3_600_000;
const DAY = 24;
export const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
export const ahead = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

export const OWN_DEVELOPER = { id: 'c-palm-crest', name: 'Palm Crest Developments' };

/** These units have photos of their own. */
const FIXED_IDS: Record<string, string> = {
  'PC-A101': 'u-1', 'PC-V01': 'u-2', 'PC-P801': 'u-3', 'PC-A203': 'u-4', 'SC-C104': 'u-5', 'SC-V01': 'u-6', 'CB-O301': 'u-7', 'CB-K101': 'u-8',
};

interface Block {
  letter: string;
  floors: [first: number, last: number];
  perFloor: number;
  type: number;
  area: number;
  bedrooms: number | null;
  pricePerSqm: number;
  views: string[];
  finishing: string;
}

/** Always gives the same share of sold units for the same building. */
const share = (code: string) => [...code].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 7) % 100;

function unitsOf(project: Project, prefix: string, blocks: Block[], soldPercent: number): Unit[] {
  return blocks.flatMap(({ letter, floors, perFloor, type, area, bedrooms, pricePerSqm, views, finishing }) =>
    Array.from({ length: floors[1] - floors[0] + 1 }, (_, row) => floors[0] + row).flatMap((floor) =>
      Array.from({ length: perFloor }, (_, index): Unit => {
        const code = `${prefix}-${letter}${floor === 0 ? `0${index + 1}` : `${floor}0${index + 1}`}`;
        const size = area + ((index * 15 + floor * 5) % 45);
        const price = Math.round((size * pricePerSqm * (1 + floor * 0.012)) / 10_000) * 10_000;
        const luck = share(code);
        const rooms = bedrooms === null ? null : bedrooms + (index % 2);
        return {
          id: FIXED_IDS[code] ?? `u-${code.toLowerCase()}`,
          projectId: project.id,
          projectName: project.name,
          code,
          type,
          areaSqm: size,
          bedrooms: rooms,
          bathrooms: rooms === null ? 1 : Math.max(1, rooms - 1),
          floor: floor === 0 ? 'أرضي' : String(floor),
          view: views[(index + floor) % views.length] ?? null,
          finishing,
          price,
          downPayment: Math.round((price * (project.downPaymentPercent ?? 10)) / 100),
          description: null,
          extras: {
            ...NO_EXTRAS, building: letter, modelCode: `${letter}${(index % 2) + 1}`, floorPosition: String(index + 1), facesStreet: (views[(index + floor) % views.length] ?? '').includes('الشارع'),
            maintenanceDeposit: Math.round(price * 0.08), paymentFrequency: PaymentFrequency.Quarterly,
          },
          status: FIXED_IDS[code] ? UnitStatus.Available : luck < soldPercent ? UnitStatus.Sold : luck < soldPercent + 10 ? UnitStatus.Reserved : UnitStatus.Available,
          visibilityMode: project.visibilityMode,
          earlyAccessEndsAtUtc: null,
          rowVersion: `v-${code}`,
          coverImageUrl: null,
        };
      }),
    ),
  );
}

function counted(project: Project, units: Unit[]): Project {
  const own = units.filter((unit) => unit.projectId === project.id);
  const open = own.filter((unit) => unit.status === UnitStatus.Available);
  return { ...project, unitCount: own.length, availableCount: open.length, fromPrice: open.length > 0 ? Math.min(...open.map((unit) => unit.price)) : null };
}

const FLAT: Omit<Block, 'letter' | 'floors' | 'perFloor'> = { type: 1, area: 125, bedrooms: 2, pricePerSqm: 47_000, views: ['الحديقة الكبيرة', 'البحيرة', 'الشارع الرئيسي'], finishing: 'نص تشطيب' };

export function seedOwnInventory(projects: Project[]) {
  const [palm, sidi, hub] = projects as [Project, Project, Project];
  const units = [
    ...unitsOf(palm, 'PC', [
      { ...FLAT, letter: 'A', floors: [1, 7], perFloor: 3 },
      { ...FLAT, letter: 'B', floors: [1, 7], perFloor: 3, area: 140, bedrooms: 3 },
      { ...FLAT, letter: 'P', floors: [8, 8], perFloor: 2, type: 6, area: 235, bedrooms: 4, pricePerSqm: 56_000, finishing: 'متشطبة' },
      { ...FLAT, letter: 'V', floors: [0, 0], perFloor: 4, type: 2, area: 310, bedrooms: 5, pricePerSqm: 76_000, views: ['البحيرة'], finishing: 'على الطوب' },
    ], 26),
    ...unitsOf(sidi, 'SC', [
      { ...FLAT, letter: 'C', floors: [1, 4], perFloor: 6, type: 8, area: 95, bedrooms: 1, pricePerSqm: 88_000, views: ['البحر', 'البحيرة'], finishing: 'متشطبة بالتكييف' },
      { ...FLAT, letter: 'V', floors: [0, 0], perFloor: 5, type: 2, area: 270, bedrooms: 4, pricePerSqm: 106_000, views: ['البحر'], finishing: 'متشطبة' },
    ], 18),
    ...unitsOf(hub, 'CB', [
      { ...FLAT, letter: 'K', floors: [1, 1], perFloor: 5, type: 11, area: 65, bedrooms: null, pricePerSqm: 95_000, views: ['الساحة'], finishing: 'متشطبة' },
      { ...FLAT, letter: 'O', floors: [2, 7], perFloor: 5, type: 9, area: 85, bedrooms: null, pricePerSqm: 92_000, views: ['الشارع الرئيسي', 'الساحة'], finishing: 'متشطبة' },
    ], 32),
  ];
  const special: Record<string, Partial<Unit>> = {
    'u-1': { description: 'شقة ناصية بتطل على الحديقة الكبيرة.' },
    'u-2': { visibilityMode: VisibilityMode.MyVipPartnersOnly, description: 'فيلا صف أول على البحيرة، لشركاء VIP بس.' },
    'u-3': { visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(36), description: 'بنتهاوس بروف خاص، لشركات VIP قبل السوق.' },
    'u-4': { status: UnitStatus.Reserved },
    'u-6': { visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(18), description: 'فيلا على البحر مباشرة.' },
    'u-8': { status: UnitStatus.Sold },
  };
  return units.map((unit) => ({ ...unit, ...special[unit.id] }));
}

export const countUnits = (projects: Project[], units: Unit[]) => projects.map((project) => counted(project, units));

// ---- What brokers see from other developers ----

export interface MarketDeveloper {
  id: string;
  name: string;
  about: string;
  email: string;
  projects: Project[];
  units: Unit[];
}

const project = (id: string, name: string, type: number, city: string, district: string, description: string, facilities: string, delivery: string, down: number, years: number): Project => ({
  id, name, type, city, district, description, facilities, deliveryDate: delivery, downPaymentPercent: down, installmentYears: years,
  status: ProjectStatus.Published, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 0, availableCount: 0, fromPrice: null, rowVersion: 'v1', coverImageUrl: null,
});

export function seedMarketDevelopers(): MarketDeveloper[] {
  const gardens = project('p-lotus-gardens', 'Lotus Gardens', ProjectType.Residential, 'القاهرة', 'العاصمة الإدارية', 'شقق ودوبلكس جنب النهر الأخضر.', 'نادي، مول صغير، حضانة، أمن 24 ساعة', '2028-06-01', 10, 7);
  const tower = project('p-lotus-tower', 'Lotus Tower', ProjectType.Administrative, 'القاهرة', 'العاصمة الإدارية', 'مكاتب وعيادات على محور رئيسي.', 'جراج، قاعات اجتماعات، كافيهات', '2027-12-01', 15, 6);
  const marina = project('p-marina-bay', 'Marina Bay', ProjectType.Coastal, 'السويس', 'العين السخنة', 'شاليهات أول صف على البحر.', 'شاطئ خاص، حمامات سباحة، مطاعم', '2027-08-01', 5, 8);
  const zayed = project('p-marina-zayed', 'Zayed Gate', ProjectType.Residential, 'الجيزة', 'الشيخ زايد', 'شقق عائلية قريبة من وصلة دهشور.', 'حديقة كبيرة، نادي، مدرسة', '2028-09-01', 10, 8);
  const lotus = [
    ...unitsOf(gardens, 'LG', [{ ...FLAT, letter: 'A', floors: [1, 5], perFloor: 4, pricePerSqm: 39_000, views: ['النهر الأخضر', 'الحديقة'] }], 20),
    ...unitsOf(tower, 'LT', [{ ...FLAT, letter: 'O', floors: [2, 6], perFloor: 4, type: 9, area: 60, bedrooms: null, pricePerSqm: 78_000, views: ['المحور'], finishing: 'متشطبة' }], 15),
  ];
  const marinaUnits = [
    ...unitsOf(marina, 'MB', [{ ...FLAT, letter: 'C', floors: [1, 4], perFloor: 5, type: 8, area: 80, bedrooms: 1, pricePerSqm: 64_000, views: ['البحر', 'حمام السباحة'], finishing: 'متشطبة' }], 25),
    ...unitsOf(zayed, 'ZG', [{ ...FLAT, letter: 'A', floors: [1, 5], perFloor: 4, area: 130, bedrooms: 3, pricePerSqm: 45_000, views: ['الحديقة'] }], 20),
  ];
  return [
    { id: 'c-lotus', name: 'Lotus Heights', about: 'مشروعات سكنية وإدارية في العاصمة الإدارية.', email: 'sales@lotusheights.example', projects: countUnits([gardens, tower], lotus), units: lotus },
    { id: 'c-marina', name: 'Marina Homes', about: 'شاليهات في العين السخنة وشقق في الشيخ زايد.', email: 'sales@marinahomes.example', projects: countUnits([marina, zayed], marinaUnits), units: marinaUnits },
  ];
}

// ---- Clients, deals and commissions ----

export const BROKERAGES = {
  nile: { id: 'c-nile-horizon', name: 'Nile Horizon Properties' },
  key: { id: 'c-cairo-key', name: 'Cairo Key Realty' },
  gate: { id: 'c-zayed-homes', name: 'Zayed Homes Realty' },
} as const;

const BROKERS = [
  { userId: 'u-brk-owner', name: 'سلمى منصور', company: BROKERAGES.nile },
  { userId: 'u-brk-senior', name: 'طارق حسن', company: BROKERAGES.nile },
  { userId: 'u-brk-key', name: 'عمر فوزي', company: BROKERAGES.key },
  { userId: 'u-brk-zayed', name: 'مها سامي', company: BROKERAGES.gate },
] as const;

const STAFF = [
  { userId: 'u-sales-dir', name: 'طارق نبيل' },
  { userId: 'u-sales-2', name: 'منة عادل' },
] as const;

type DealRow = [customer: string, unit: string, broker: 0 | 1 | 2 | 3, staff: 0 | 1, status: DealStatusValue, daysAgo: number, note: string | null];

/** The unit of every deal has the status that the deal gives it. */
const DEALS: DealRow[] = [
  ['نادية عبد الرحمن', 'PC-B203', 0, 0, DealStatus.Negotiation, 3, 'العميل بيجهز شيك الحجز.'],
  ['أحمد الشاذلي', 'SC-C203', 0, 0, DealStatus.Reserved, 4, 'دفع مبلغ الحجز.'],
  ['منى الجندي', 'PC-A302', 1, 1, DealStatus.Contracted, 6, 'العقد اتوقع.'],
  ['خالد عبد العزيز', 'PC-A401', 0, 0, DealStatus.Viewing, 2, 'المعاينة يوم الخميس.'],
  ['ريهام فؤاد', 'CB-O402', 2, 1, DealStatus.Contacted, 1, null],
  ['حسام الديب', 'PC-B302', 3, 1, DealStatus.Reserved, 9, 'مستنيين باقي المقدم.'],
  ['ياسمين رأفت', 'SC-V03', 0, 0, DealStatus.Accepted, 1, null],
  ['محمود السيد', 'PC-B601', 2, 0, DealStatus.Viewing, 5, 'عجبته الوحدة وبيقارن السعر.'],
  ['دينا شوقي', 'PC-B501', 0, 0, DealStatus.Sold, 8, 'استلم نسخة العقد.'],
  ['عمرو البدري', 'PC-A502', 1, 1, DealStatus.Sold, 19, null],
  ['هبة الله سامح', 'SC-C301', 0, 0, DealStatus.Sold, 27, null],
  ['وليد منير', 'CB-O303', 2, 1, DealStatus.Sold, 44, null],
  ['سارة لطفي', 'PC-B102', 0, 0, DealStatus.Sold, 58, null],
  ['إيهاب زكي', 'PC-A603', 3, 1, DealStatus.Sold, 76, null],
  ['نور حمدي', 'SC-C402', 0, 0, DealStatus.Sold, 95, null],
  ['شادي كمال', 'PC-B403', 1, 1, DealStatus.Sold, 121, null],
  ['مروة حلمي', 'CB-O501', 2, 0, DealStatus.Sold, 150, null],
  ['باسم رشدي', 'PC-A701', 2, 1, DealStatus.Lost, 33, 'اشترى في مشروع تاني.'],
];

type LeadRow = [customer: string, unit: string, broker: 0 | 1 | 2 | 3, status: LeadStatusValue, hoursAgo: number, budget: number, note: string | null];

const LEADS: LeadRow[] = [
  ['شريف المصري', 'PC-A101', 0, LeadStatus.Pending, 5, 7_500_000, 'العميل عايز تقسيط على 8 سنين.'],
  ['لمياء حسين', 'SC-C104', 1, LeadStatus.Pending, 9, 9_500_000, 'عايزة شاليه بيطل على البحر.'],
  ['كريم فاروق', 'PC-B703', 2, LeadStatus.UnderReview, 26, 8_000_000, null],
  ['آية صبري', 'CB-O601', 3, LeadStatus.Pending, 31, 9_000_000, 'محتاجة مكتب قريب من المدخل.'],
  ['تامر وجدي', 'PC-A202', 0, LeadStatus.Accepted, 52, 6_800_000, 'هيعاين يوم السبت.'],
  ['رنا الشربيني', 'SC-V02', 0, LeadStatus.UpdateRequested, 70, 30_000_000, null],
  ['مصطفى عيد', 'PC-B402', 2, LeadStatus.Accepted, 98, 7_900_000, null],
  ['نهى مجدي', 'PC-A501', 1, LeadStatus.Rejected, 140, 5_000_000, null],
];

const day = (hours: number) => ago(hours).slice(0, 10).replaceAll('-', '');
const code = (seed: number) => ((seed * 7_919 + 1_048_583) % 16_777_215).toString(16).toUpperCase().padStart(6, '0');
const phone = (seed: number) => `+2010${String((seed * 7_654_321 + 12_345_678) % 100_000_000).padStart(8, '0')}`;

export const statusOfUnit = (deal: DealStatusValue) =>
  deal === DealStatus.Sold ? UnitStatus.Sold : deal === DealStatus.Reserved || deal === DealStatus.Contracted ? UnitStatus.Reserved : UnitStatus.Available;

/** Makes the units agree with the deals below. */
export function markDealUnits(units: Unit[]) {
  for (const [, unitCode, , , status] of DEALS) {
    const unit = units.find((item) => item.code === unitCode);
    if (unit) unit.status = statusOfUnit(status);
  }
  for (const [, unitCode] of LEADS) {
    const unit = units.find((item) => item.code === unitCode);
    if (unit) unit.status = UnitStatus.Available;
  }
}

function leadOf(row: LeadRow, index: number, units: Unit[], dealId: string | null): LeadDetail {
  const [customer, unitCode, brokerIndex, status, hoursAgo, budget, note] = row;
  const unit = units.find((item) => item.code === unitCode);
  const broker = BROKERS[brokerIndex];
  const decided = status !== LeadStatus.Pending && status !== LeadStatus.UnderReview;
  const reference = `CIL-${day(hoursAgo)}-${code(index + 11)}`;
  return {
    summary: {
      id: `lead-${index + 1}`,
      referenceCode: reference,
      developerTenantId: OWN_DEVELOPER.id,
      developerName: OWN_DEVELOPER.name,
      brokerageTenantId: broker.company.id,
      brokerageName: broker.company.name,
      brokerUserId: broker.userId,
      brokerDisplayName: broker.name,
      projectId: unit?.projectId ?? 'p-palm-crest',
      projectName: unit?.projectName ?? 'Palm Crest East',
      unitId: unit?.id ?? null,
      unitCode,
      customerFullName: customer,
      customerPhone: phone(index + 3),
      customerEmail: null,
      customerBudget: budget,
      currencyCode: 'EGP',
      leadSource: 'علاقات البروكر',
      submittedAtUtc: ago(hoursAgo),
      status,
      canBrokerEditCoreFields: status === LeadStatus.Pending || status === LeadStatus.UnderReview || status === LeadStatus.UpdateRequested,
      rejectionReason: status === LeadStatus.Rejected ? 'العميل متسجل قبل كده من شركة تانية.' : null,
      updateRequestMessage: status === LeadStatus.UpdateRequested ? 'محتاجين رقم تليفون تاني للعميل.' : null,
      assignedEmployeeUserId: decided ? STAFF[index % 2]?.userId ?? null : null,
      assignedEmployeeDisplayName: decided ? STAFF[index % 2]?.name ?? null : null,
      convertedDealId: dealId,
      lastNotePreview: note,
      lastActivityAtUtc: ago(Math.max(1, hoursAgo - 3)),
      rowVersion: `lv-${index}`,
    },
    notes: note
      ? [{ id: `ln-${index}`, authorUserId: broker.userId, authorDisplayName: broker.name, authorCompanyType: CompanyType.Brokerage, content: note, isInternal: false, createdAtUtc: ago(hoursAgo) }]
      : [],
    history: [
      {
        id: `lh-${index}`,
        actorUserId: broker.userId,
        actorDisplayName: broker.name,
        actorCompanyType: CompanyType.Brokerage,
        eventType: 'LEAD_REGISTERED',
        fromStatus: null,
        toStatus: LeadStatus.Pending,
        summary: `سجل العميل برقم ${reference}`,
        occurredAtUtc: ago(hoursAgo),
      },
    ],
  };
}

export function seedCrm(units: Unit[]) {
  const deals: DealDetail[] = [];
  const converted: LeadDetail[] = [];
  DEALS.forEach(([customer, unitCode, brokerIndex, staffIndex, status, daysAgo, note], index) => {
    const unit = units.find((item) => item.code === unitCode);
    if (!unit) return;
    const hours = daysAgo * DAY;
    const id = `deal-${index + 1}`;
    const lead = leadOf([customer, unitCode, brokerIndex, LeadStatus.Converted, hours + 14 * DAY, unit.price, note], 40 + index, units, id);
    converted.push(lead);
    const staff = STAFF[staffIndex];
    const reference = `DL-${day(hours + 10 * DAY)}-${code(index + 71)}`;
    const step = (key: string, from: DealStatusValue | null, to: DealStatusValue, text: string, at: number) => ({
      id: `dh-${index}-${key}`, actorUserId: staff.userId, actorDisplayName: staff.name, actorCompanyType: CompanyType.Developer,
      eventType: from === null ? 'DEAL_CREATED' : 'STAGE_CHANGED', fromStatus: from, toStatus: to, summary: text, occurredAtUtc: ago(at),
    });
    deals.push({
      summary: {
        ...lead.summary,
        id,
        dealReference: reference,
        leadId: lead.summary.id,
        leadReferenceCode: lead.summary.referenceCode,
        dealValue: unit.price,
        disclosedCommissionNote: 'حسب اتفاق العمولة الأساسي',
        status,
        statusReason: status === DealStatus.Lost ? note : null,
        responsibleEmployeeUserId: staff.userId,
        responsibleEmployeeDisplayName: staff.name,
        reservedAtUtc: status === DealStatus.Reserved || status === DealStatus.Contracted || status === DealStatus.Sold ? ago(hours + 3 * DAY) : null,
        contractedAtUtc: status === DealStatus.Contracted || status === DealStatus.Sold ? ago(hours + DAY) : null,
        closedAtUtc: status === DealStatus.Sold || status === DealStatus.Lost ? ago(hours) : null,
        lastNotePreview: note,
        lastActivityAtUtc: ago(hours),
        createdAtUtc: ago(hours + 10 * DAY),
        rowVersion: `dv-${index}`,
      },
      notes: note
        ? [{ id: `dn-${index}`, authorUserId: staff.userId, authorDisplayName: staff.name, authorCompanyType: CompanyType.Developer, content: note, isInternal: false, createdAtUtc: ago(hours) }]
        : [],
      history: [
        ...(status === DealStatus.Accepted ? [] : [step('now', DealStatus.Accepted, status, 'مرحلة الصفقة اتغيرت', hours)]),
        step('new', null, DealStatus.Accepted, `الصفقة ${reference} اتعملت`, hours + 10 * DAY),
      ],
      documents: [],
    });
  });
  return { deals, leads: [...LEADS.map((row, index) => leadOf(row, index, units, null)), ...converted] };
}

export function seedCommissions(deals: DealDetail[]): CommissionRecordDetail[] {
  const closed = deals.filter(({ summary }) => summary.status === DealStatus.Sold || summary.status === DealStatus.Contracted);
  return closed.map(({ summary: deal }, index): CommissionRecordDetail => {
    const rate = deal.brokerageTenantId === BROKERAGES.nile.id ? 3 : 2.5;
    const total = Math.round((deal.dealValue * rate) / 100);
    const status: CommissionStatusValue =
      deal.status === DealStatus.Contracted ? CommissionStatus.Eligible : index < 2 ? CommissionStatus.Approved : index < 4 ? CommissionStatus.PartiallyPaid : CommissionStatus.Paid;
    const paid = status === CommissionStatus.Paid ? total : status === CommissionStatus.PartiallyPaid ? Math.round(total / 2) : 0;
    const at = deal.closedAtUtc ?? deal.lastActivityAtUtc;
    const reference = `COM-${at.slice(0, 10).replaceAll('-', '')}-${code(index + 201)}`;
    const recordedBy = 'كريم المصري';
    return {
      summary: {
        id: `com-${index + 1}`, referenceCode: reference, dealId: deal.id, dealReference: deal.dealReference,
        developerTenantId: deal.developerTenantId, developerName: deal.developerName, brokerageTenantId: deal.brokerageTenantId, brokerageName: deal.brokerageName,
        brokerUserId: deal.brokerUserId, brokerDisplayName: deal.brokerDisplayName, projectId: deal.projectId, projectName: deal.projectName, unitId: deal.unitId, unitCode: deal.unitCode,
        appliedPlanName: 'عمولات بالم كريست 2026', appliedRuleSummary: rate === 3 ? 'نسبة شركاء VIP (3%)' : 'النسبة الأساسية (2.5%)',
        dealValue: deal.dealValue, calculationType: CommissionCalculationType.Percentage, appliedRatePercent: rate,
        baseCommissionAmount: total, bonusAmount: 0, totalCommissionAmount: total, paidAmount: paid, remainingAmount: total - paid, currencyCode: 'EGP', status,
        isDisclosedToBrokerage: true, eligibilityNotes: 'النص عند توقيع العقد، والنص التاني بعد 90 يوم.', internalFinanceNotes: null, cancellationReason: null,
        eligibleAtUtc: at, approvedAtUtc: status === CommissionStatus.Eligible ? null : at, paidInFullAtUtc: status === CommissionStatus.Paid ? at : null, createdAtUtc: at, rowVersion: `crv-${index}`,
      },
      payments: paid > 0
        ? [{ id: `pay-${index}`, amount: paid, currencyCode: 'EGP', paymentMethod: CommissionPaymentMethod.BankTransfer, referenceNumber: `TRF-${code(index + 301)}`, paidAtUtc: at, sharedNote: 'اتحولت على حساب الشركة.', internalFinanceNote: null, recordedByDisplayName: recordedBy, createdAtUtc: at }]
        : [],
      history: [
        { id: `ch-${index}`, actorDisplayName: recordedBy, eventType: 'COMMISSION_CREATED', fromStatus: null, toStatus: CommissionStatus.Pending, previousAmount: null, newAmount: total, summary: `العمولة ${reference} اتسجلت`, isInternalOnly: false, occurredAtUtc: at },
      ],
    };
  });
}
