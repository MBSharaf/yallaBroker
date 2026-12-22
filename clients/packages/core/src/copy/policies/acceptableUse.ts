import type { PolicyCopy } from './types';

export const acceptableUsePolicy: PolicyCopy = {
  en: {
    title: 'Acceptable Use Policy',
    summary: 'Simple rules that keep the platform honest and safe for every company. They are part of the Terms of Use.',
    sections: [
      {
        heading: 'Listings and offers',
        items: [
          'Publish only projects and units that your company has the right to sell or market.',
          'Do not publish false prices, false availability, misleading photos or offers that do not exist.',
          'Follow the licensing and real estate advertising rules that apply to your company.',
        ],
      },
      {
        heading: 'Client data',
        items: [
          'Register a client only with their permission and with correct details.',
          'Do not register invented clients or register a client only to block another company.',
          'Do not use client data that you see here for anything outside the deal, and do not sell or publish it.',
        ],
      },
      {
        heading: 'Chat and messages',
        items: [
          'Do not send spam, insults, threats, hate speech or illegal content.',
          'Do not pretend to be another person or company.',
          'Do not send payment card numbers, passwords or identity documents in a chat.',
        ],
      },
      {
        heading: 'Security',
        items: [
          'Do not try to open another company’s data or go around permissions and limits.',
          'Do not upload harmful files.',
          'Do not copy the platform’s data in bulk with automatic tools without our written permission.',
          'If you find a security problem, tell us privately through the contact page and do not use it.',
        ],
      },
      {
        heading: 'If someone breaks the rules',
        text: [
          'We can remove the content, warn the company, or suspend the account, depending on how serious it is. We report crimes to the authorities when the law requires it.',
          'To report a problem, write to us through the contact page and choose “Complaint or report”.',
        ],
      },
    ],
  },
  ar: {
    title: 'سياسة الاستخدام المقبول',
    summary: 'قواعد بسيطة تحافظ على صدق المنصة وأمانها لكل الشركات، وهي جزء من شروط الاستخدام.',
    sections: [
      {
        heading: 'المشروعات والعروض',
        items: [
          'انشر فقط المشروعات والوحدات التي يحق لشركتك بيعها أو تسويقها.',
          'لا تنشر أسعارًا أو حالة توفر غير صحيحة، أو صورًا مضللة، أو عروضًا غير موجودة.',
          'التزم بقواعد الترخيص والإعلان العقاري التي تنطبق على شركتك.',
        ],
      },
      {
        heading: 'بيانات العملاء',
        items: [
          'سجّل العميل بموافقته فقط وببيانات صحيحة.',
          'لا تسجل عملاء وهميين، ولا تسجل عميلًا لمجرد منع شركة أخرى.',
          'لا تستخدم بيانات العملاء التي تراها هنا خارج نطاق الصفقة، ولا تبعها أو تنشرها.',
        ],
      },
      {
        heading: 'المحادثات والرسائل',
        items: [
          'لا ترسل رسائل مزعجة، أو إهانات، أو تهديدات، أو خطاب كراهية، أو محتوى مخالفًا للقانون.',
          'لا تنتحل صفة شخص أو شركة أخرى.',
          'لا ترسل أرقام بطاقات الدفع أو كلمات المرور أو مستندات الهوية في المحادثات.',
        ],
      },
      {
        heading: 'الأمان',
        items: [
          'لا تحاول فتح بيانات شركة أخرى، أو تجاوز الصلاحيات والحدود.',
          'لا ترفع ملفات ضارة.',
          'لا تنسخ بيانات المنصة بكميات كبيرة بأدوات آلية بدون إذن مكتوب منا.',
          'إذا وجدت مشكلة أمنية، أبلغنا بشكل خاص من صفحة «تواصل معنا» ولا تستغلها.',
        ],
      },
      {
        heading: 'عند مخالفة القواعد',
        text: [
          'يحق لنا حذف المحتوى، أو تنبيه الشركة، أو إيقاف الحساب، حسب خطورة المخالفة. ونبلغ الجهات المختصة بالجرائم عندما يلزمنا القانون.',
          'للإبلاغ عن مشكلة، راسلنا من صفحة «تواصل معنا» واختر «شكوى أو بلاغ».',
        ],
      },
    ],
  },
};
