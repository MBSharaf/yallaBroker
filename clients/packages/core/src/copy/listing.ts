import { AR_NOUNS, countAr } from '../format';
/** Texts for uploading and sharing units, on the website and in the phone app. */
const en = {
  upload: 'Upload an Excel sheet',
  uploadText: 'All the units of a project from one file: prices, down payments, commissions and photos.',
  project: 'Project',
  newProject: 'A new project',
  next: 'Continue',
  template: 'Download a ready sheet',
  columns: 'The file can have: unit code, price, area, type, rooms, floor, down payment, installment years, broker commission, status and photo links.',
  byAi: 'The AI read your columns',
  bySystem: 'The columns were read automatically',
  photos: (count: string) => (count === '1' ? '1 photo' : `${count} photos`),
  photosTitle: 'Photos of the project (optional)',
  photosText: 'Two ways, and you can use both: put photo links in the Excel sheet, or upload photos or a PDF here. Every page of the PDF becomes a photo.',
  photosButton: 'Choose photos or a PDF',
  photosBusy: (done: number, total: number) => `Uploading ${done} of ${total}`,
  photosDone: (count: number) => `${count} photos added to the project.`,
  photosFailed: 'This file could not be read. Try another file.',
  share: 'Send on WhatsApp',
  shareTitle: (code: string) => `Send unit ${code} on WhatsApp`,
};

const ar: typeof en = {
  upload: 'ارفع شيت إكسل',
  uploadText: 'كل وحدات المشروع من ملف واحد: الأسعار والمقدم والعمولة والصور.',
  project: 'المشروع',
  newProject: 'مشروع جديد',
  next: 'كمّل',
  template: 'نزّل شيت جاهز',
  columns: 'الملف ممكن يبقى فيه: كود الوحدة، السعر، المساحة، النوع، الغرف، الدور، المقدم، سنوات التقسيط، عمولة البروكر، الحالة، ولينكات الصور.',
  byAi: 'الذكاء الاصطناعي قرا أعمدة الملف',
  bySystem: 'الأعمدة اتقرت لوحدها',
  photos: (count) => countAr(Number(count), AR_NOUNS.photo),
  photosTitle: 'صور المشروع (اختياري)',
  photosText: 'عندك طريقتين وتقدر تستخدم الاتنين: حط لينكات الصور في شيت الإكسل، أو ارفع هنا صور أو ملف PDF. كل صفحة في الـPDF هتبقى صورة.',
  photosButton: 'اختار صور أو PDF',
  photosBusy: (done, total) => `بنرفع ${done} من ${total}`,
  photosDone: (count) => `الصور اللي اتضافت للمشروع: ${count}.`,
  photosFailed: 'الملف ده مش مقروء. جرب ملف تاني.',
  share: 'ابعتها واتساب',
  shareTitle: (code) => `ابعت الوحدة ${code} واتساب`,
};

export const listingCopy = { en, ar };
