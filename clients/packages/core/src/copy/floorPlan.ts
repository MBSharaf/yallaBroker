import type { Locale } from '../errors';
import type { PlanRoom } from '../floorPlan';

const en = {
  title: 'Drawing of the unit',
  note: 'An illustration made from the developer\'s drawing. The furniture is not part of the unit.',
  drawn: 'Interactive',
  original: 'Original',
  originalAlt: 'Original drawing from the developer',
  label: 'Drawing of the unit. Choose a room from the list, or press it on the drawing.',
  rooms: 'Rooms',
  tour: 'Tour the unit',
  stop: 'Stop the tour',
  raised: '3D look',
  whole: 'Whole drawing',
  pressRoom: 'Press any room',
  pressText: 'The drawing moves closer and shows its size. You can also zoom and move it.',
  width: 'Width',
  length: 'Length',
  area: 'Area',
  metre: 'm',
  squareMetre: 'm²',
  noSize: 'The size of this room is not written on the drawing.',
  mapTitle: 'Place in the project',
  mapAlt: 'Master plan of the project',
  mapHere: (building: string) => `Building ${building} is here`,
  types: {
    reception: 'Reception', living: 'Living room', dining: 'Dining room', bedroom: 'Bedroom', master_bedroom: 'Master bedroom', kitchen: 'Kitchen', bathroom: 'Bathroom', toilet: 'Toilet', corridor: 'Corridor',
    entrance: 'Entrance', dressing: 'Dressing room', terrace: 'Terrace', balcony: 'Balcony', laundry: 'Laundry', storage: 'Storage', office: 'Office', maid_room: 'Maid\'s room', stairs: 'Stairs', garden: 'Garden', roof: 'Roof', other: 'Room',
  } as Record<string, string>,
};

const ar: typeof en = {
  title: 'رسمة الوحدة',
  note: 'رسم توضيحي من رسمة المطور. العفش مش ضمن الوحدة.',
  drawn: 'تفاعلية',
  original: 'الأصلية',
  originalAlt: 'الرسمة الأصلية من المطور',
  label: 'رسمة الوحدة. اختار أوضة من القايمة أو اضغط عليها في الرسمة.',
  rooms: 'الأوض',
  tour: 'جولة في الوحدة',
  stop: 'وقّف الجولة',
  raised: 'شكل مجسّم',
  whole: 'الرسمة كاملة',
  pressRoom: 'اضغط على أي أوضة',
  pressText: 'الرسمة هتقرّب عليها وتوريك مقاسها. وتقدر تكبّر وتحرّك.',
  width: 'العرض',
  length: 'الطول',
  area: 'المساحة',
  metre: 'م',
  squareMetre: 'م²',
  noSize: 'مقاس الأوضة دي مش مكتوب على الرسمة.',
  mapTitle: 'مكانها في المشروع',
  mapAlt: 'الماستر بلان بتاع المشروع',
  mapHere: (building) => `مبنى ${building} هنا`,
  types: {
    reception: 'الريسبشن', living: 'الليفنج', dining: 'السفرة', bedroom: 'غرفة نوم', master_bedroom: 'الغرفة الرئيسية', kitchen: 'المطبخ', bathroom: 'الحمام', toilet: 'التواليت', corridor: 'الطرقة',
    entrance: 'المدخل', dressing: 'الدريسنج', terrace: 'التراس', balcony: 'البلكونة', laundry: 'الغسيل', storage: 'المخزن', office: 'المكتب', maid_room: 'غرفة الخدمة', stairs: 'السلم', garden: 'الجنينة', roof: 'الروف', other: 'أوضة',
  },
};

export const floorPlanCopy: Record<Locale, typeof en> = { en, ar };

export const roomName = ({ type, number }: Pick<PlanRoom, 'type' | 'number'>, locale: Locale) => {
  const name = floorPlanCopy[locale].types[type] ?? floorPlanCopy[locale].types.other ?? '';
  return number > 0 ? `${name} ${number}` : name;
};

/** "3.6" and "12.96" become 3.6 and 13: one digit is enough for an area. */
export const roomNumbers = ({ size }: Pick<PlanRoom, 'size'>) => size && { width: String(+size.w.toFixed(2)), length: String(+size.h.toFixed(2)), area: String(+(size.w * size.h).toFixed(1)) };
