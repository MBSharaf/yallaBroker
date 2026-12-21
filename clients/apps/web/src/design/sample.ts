/** Sample records for the design screens. Each list is replaced by its API in Phases 8 to 16. */
export interface Text {
  en: string;
  ar: string;
}

export interface Project {
  id: string;
  name: Text;
  developer: Text;
  area: 'newCairo' | 'zayed' | 'northCoast' | 'newCapital';
  price: number;
  units: number;
  vip: boolean;
  syncedMinutes: number;
}

export const AREAS: Record<Project['area'], Text> = {
  newCairo: { en: 'New Cairo', ar: 'القاهرة الجديدة' },
  zayed: { en: 'Sheikh Zayed', ar: 'الشيخ زايد' },
  northCoast: { en: 'North Coast', ar: 'الساحل الشمالي' },
  newCapital: { en: 'New Capital', ar: 'العاصمة الجديدة' },
};

const PALM: Text = { en: 'Palm Crest', ar: 'بالم كريست' };
const CREST: Text = { en: 'Crest Homes', ar: 'كريست هومز' };

export const PROJECTS: Project[] = [
  { id: 'zayed-heights', name: { en: 'Zayed Heights III', ar: 'زايد هايتس 3' }, developer: PALM, area: 'zayed', price: 9_800_000, units: 36, vip: true, syncedMinutes: 2 },
  { id: 'palm-east', name: { en: 'Palm Crest East', ar: 'بالم كريست إيست' }, developer: PALM, area: 'newCairo', price: 6_750_000, units: 42, vip: false, syncedMinutes: 12 },
  { id: 'coast-north', name: { en: 'Crest Coast North', ar: 'كريست كوست نورث' }, developer: CREST, area: 'northCoast', price: 11_400_000, units: 19, vip: true, syncedMinutes: 30 },
  { id: 'capital-park', name: { en: 'Capital Park', ar: 'كابيتال بارك' }, developer: CREST, area: 'newCapital', price: 5_200_000, units: 64, vip: false, syncedMinutes: 45 },
  { id: 'east-gate', name: { en: 'East Gate', ar: 'إيست جيت' }, developer: PALM, area: 'newCairo', price: 8_200_000, units: 27, vip: false, syncedMinutes: 8 },
  { id: 'bay-view', name: { en: 'Bay View', ar: 'باي فيو' }, developer: CREST, area: 'northCoast', price: 7_900_000, units: 31, vip: false, syncedMinutes: 55 },
];

export interface Unit {
  code: string;
  type: Text;
  bedrooms: number;
  area: number;
  price: number;
}

export const UNITS: Unit[] = [
  { code: 'PC-A104', type: { en: 'Apartment', ar: 'شقة' }, bedrooms: 3, area: 165, price: 8_950_000 },
  { code: 'PC-V208', type: { en: 'Villa', ar: 'فيلا' }, bedrooms: 5, area: 320, price: 24_500_000 },
  { code: 'PC-A309', type: { en: 'Apartment', ar: 'شقة' }, bedrooms: 2, area: 125, price: 6_750_000 },
  { code: 'PC-T012', type: { en: 'Townhouse', ar: 'تاون هاوس' }, bedrooms: 4, area: 215, price: 14_200_000 },
];

export type DiffKind = 'price' | 'status' | 'new' | 'plan';
export interface DiffRow {
  code: string;
  details: Text;
  before: Text;
  after: Text;
  kind: DiffKind;
}

const same = (text: string): Text => ({ en: text, ar: text });

export const DIFF: DiffRow[] = [
  { code: 'PC-B4-201', details: { en: '3 bedrooms · 165 m²', ar: '3 غرف · 165 م²' }, before: same('7,200,000'), after: same('7,650,000'), kind: 'price' },
  { code: 'PC-B2-104', details: { en: '2 bedrooms · 125 m²', ar: 'غرفتان · 125 م²' }, before: { en: 'Available', ar: 'متاحة' }, after: { en: 'Sold', ar: 'مباعة' }, kind: 'status' },
  { code: 'PC-V1-009', details: { en: 'Villa · 280 m²', ar: 'فيلا · 280 م²' }, before: same('–'), after: same('18,400,000'), kind: 'new' },
  { code: 'PC-B4-305', details: { en: '3 bedrooms · 172 m²', ar: '3 غرف · 172 م²' }, before: { en: '8 years · 10% down', ar: '8 سنوات · مقدم 10%' }, after: { en: '10 years · 5% down', ar: '10 سنوات · مقدم 5%' }, kind: 'plan' },
  { code: 'PC-B1-012', details: { en: 'Garden · 140 m²', ar: 'بحديقة · 140 م²' }, before: same('6,100,000'), after: same('6,450,000'), kind: 'price' },
];

export interface Message {
  id: string;
  from: 'broker' | 'ai' | 'employee';
  text: Text;
}

export interface Thread {
  id: string;
  company: Text;
  broker: Text;
  needsHuman: boolean;
  vip: boolean;
  messages: Message[];
}

export const THREADS: Thread[] = [
  {
    id: 'nile',
    company: { en: 'Nile Edge Properties', ar: 'نايل إيدج' },
    broker: { en: 'Karim Adel', ar: 'كريم عادل' },
    needsHuman: true,
    vip: true,
    messages: [
      { id: 'nile-1', from: 'broker', text: { en: 'Is PC-B4-201 open to the 10-year plan with 5% down?', ar: 'هل الوحدة PC-B4-201 متاحة على 10 سنوات بمقدم 5%؟' } },
      { id: 'nile-2', from: 'ai', text: { en: 'Yes. It is EGP 7.65M with 5% down over 10 years. Delivery is Q4 2028.', ar: 'نعم. سعرها 7.65 مليون جنيه بمقدم 5% على 10 سنوات، والتسليم في الربع الأخير من 2028.' } },
      { id: 'nile-3', from: 'broker', text: { en: 'The client wants a 5% cash discount approved.', ar: 'العميل يريد الموافقة على خصم نقدي 5%.' } },
    ],
  },
  {
    id: 'west',
    company: { en: 'Cairo West Realty', ar: 'كايرو ويست' },
    broker: { en: 'Sara Ali', ar: 'سارة علي' },
    needsHuman: false,
    vip: false,
    messages: [
      { id: 'west-1', from: 'broker', text: { en: 'Can you send the brochure?', ar: 'ممكن ترسل البروشور؟' } },
      { id: 'west-2', from: 'ai', text: { en: 'Here is the newest brochure as a PDF.', ar: 'هذا أحدث بروشور بصيغة PDF.' } },
    ],
  },
  {
    id: 'prime',
    company: { en: 'Prime Realty Group', ar: 'برايم ريالتي' },
    broker: { en: 'Omar Sherif', ar: 'عمر شريف' },
    needsHuman: false,
    vip: true,
    messages: [
      { id: 'prime-1', from: 'broker', text: { en: 'What is the price of PC-B4-201?', ar: 'كم سعر PC-B4-201؟' } },
      { id: 'prime-2', from: 'ai', text: { en: 'It is EGP 7,650,000.', ar: 'السعر 7,650,000 جنيه.' } },
    ],
  },
];

export type CilStatus = 'locked' | 'closed' | 'expired';
export interface Cil {
  id: string;
  client: Text;
  project: Text;
  unit: string;
  price: number;
  commissionRate: number;
  registeredAtUtc: string;
  daysLeft: number;
  status: CilStatus;
  hash: string;
}

export const CILS: Cil[] = [
  { id: 'CIL-4821', client: { en: 'Ahmed Hassan', ar: 'أحمد حسن' }, project: { en: 'Palm Crest East', ar: 'بالم كريست إيست' }, unit: 'PC-V208', price: 24_500_000, commissionRate: 2.5, registeredAtUtc: '2026-12-18T08:14:22Z', daysLeft: 14, status: 'locked', hash: '9f2c41d07ab86e35c1f4a2b98d3376e0f5a1c9047be2d86a13ce50f7b842d91e' },
  { id: 'CIL-4819', client: { en: 'Mona Karim', ar: 'منى كريم' }, project: { en: 'Crest Coast North', ar: 'كريست كوست نورث' }, unit: 'CN-112', price: 11_400_000, commissionRate: 3, registeredAtUtc: '2026-12-17T14:32:05Z', daysLeft: 0, status: 'closed', hash: '41b7e90c2fd5a8366ec0174fb9d2835a7c61f0be94d3a25870ef1b6cd9428a37' },
  { id: 'CIL-4812', client: { en: 'Omar Sherif', ar: 'عمر شريف' }, project: { en: 'East Gate', ar: 'إيست جيت' }, unit: 'EG-045', price: 8_200_000, commissionRate: 2.5, registeredAtUtc: '2026-12-15T12:15:40Z', daysLeft: 9, status: 'locked', hash: 'c80d5f1e7ba92346d0ae8c5127f9b34e61d20c7fa85e93b1046dfe27c5a1b983' },
  { id: 'CIL-4805', client: { en: 'Karim Nabil', ar: 'كريم نبيل' }, project: { en: 'Zayed Heights III', ar: 'زايد هايتس 3' }, unit: 'ZH-201', price: 9_800_000, commissionRate: 3, registeredAtUtc: '2026-11-12T09:40:11Z', daysLeft: 0, status: 'expired', hash: '07ea9cd3518fb264a1c5e07d92bf483610de7a5cf8324be91d06c7fa5b83e42d' },
];
