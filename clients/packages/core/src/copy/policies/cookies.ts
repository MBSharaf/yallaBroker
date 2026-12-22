import type { PolicyCopy } from './types';

/** Names and lifetimes come from PlatformCookieNames and AuthOptions in the API, and from the ui package. */
export const cookiePolicy: PolicyCopy = {
  en: {
    title: 'Cookie Policy',
    summary:
      'We use only the cookies that sign-in and security need. We have no advertising cookies and no tracking tools.',
    sections: [
      {
        heading: 'Cookies we set when you sign in',
        items: [
          'app_auth keeps you signed in. It lasts 15 minutes and is renewed while you use the site.',
          'app_refresh renews your session. It lasts up to 14 days.',
          'XSRF-TOKEN protects your requests from forged ones. It lasts up to 14 days.',
        ],
        text: ['Signing out removes them. The site cannot keep you signed in without them.'],
      },
      {
        heading: 'Preferences saved in your browser',
        items: ['yb-locale remembers your language.', 'yb-theme remembers the light or dark look.'],
        text: ['These two values stay in your browser and contain no personal data.'],
      },
      {
        heading: 'Services from other companies',
        items: [
          'The payment page belongs to Paymob and has its own cookies and policy.',
          'Some photos on the home page load from an outside image service. That service can see your IP address, as any website you visit can.',
        ],
      },
      {
        heading: 'The mobile app',
        text: ['The app does not use cookies. It keeps your session in the secure storage of your phone.'],
      },
      {
        heading: 'Your control',
        text: [
          'You can delete or block cookies in your browser settings. If you block ours, the public pages still work, but you cannot sign in.',
          'If we ever want to add cookies that the service does not need, we will ask for your consent first.',
        ],
      },
    ],
  },
  ar: {
    title: 'سياسة ملفات تعريف الارتباط',
    summary:
      'نستخدم فقط ملفات تعريف الارتباط (الكوكيز) اللازمة لتسجيل الدخول والأمان. لا توجد لدينا كوكيز إعلانية أو أدوات تتبع.',
    sections: [
      {
        heading: 'ملفات نحفظها عند تسجيل الدخول',
        items: [
          'الملف app_auth يبقيك مسجل الدخول. مدته 15 دقيقة ويتجدد أثناء استخدامك للموقع.',
          'الملف app_refresh يجدد جلستك. مدته حتى 14 يومًا.',
          'الملف XSRF-TOKEN يحمي طلباتك من التزوير. مدته حتى 14 يومًا.',
        ],
        text: ['تُحذف هذه الملفات عند تسجيل الخروج، ولا يمكن للموقع أن يبقيك مسجل الدخول بدونها.'],
      },
      {
        heading: 'تفضيلات محفوظة في متصفحك',
        items: ['القيمة yb-locale تتذكر لغتك.', 'القيمة yb-theme تتذكر المظهر الفاتح أو الداكن.'],
        text: ['تبقى هاتان القيمتان في متصفحك، ولا تحتويان على بيانات شخصية.'],
      },
      {
        heading: 'خدمات من شركات أخرى',
        items: [
          'صفحة الدفع تابعة لشركة Paymob، ولها ملفاتها وسياستها الخاصة.',
          'بعض صور الصفحة الرئيسية تُحمّل من خدمة صور خارجية، ويمكن لهذه الخدمة أن ترى عنوان IP الخاص بك مثل أي موقع تزوره.',
        ],
      },
      {
        heading: 'تطبيق الموبايل',
        text: ['لا يستخدم التطبيق ملفات تعريف الارتباط، ويحفظ جلستك في التخزين الآمن بهاتفك.'],
      },
      {
        heading: 'التحكم في يدك',
        text: [
          'يمكنك حذف ملفات تعريف الارتباط أو منعها من إعدادات المتصفح. إذا منعت ملفاتنا، تظل الصفحات العامة تعمل، لكن لن تتمكن من تسجيل الدخول.',
          'إذا أردنا يومًا إضافة ملفات لا تحتاجها الخدمة، سنطلب موافقتك أولًا.',
        ],
      },
    ],
  },
};
