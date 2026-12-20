const en = {
  navLabel: 'Main navigation',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  skip: 'Skip to content',
  signOut: 'Sign out',
  areas: { admin: 'Super Admin', developer: 'Developer Portal', brokerage: 'Brokerage Portal' },
  noAccessTitle: 'You Do Not Have Access',
  noAccess: 'Ask your company administrator if you need this page.',
  pages: {
    overview: { title: 'Platform Overview', subtitle: 'Companies and verification' },
    verification: { title: 'KYC Approvals', subtitle: 'Companies waiting for a decision' },
    companies: { title: 'Companies', subtitle: 'Every company on the platform' },
    company: { title: 'Company File', subtitle: 'Details, documents and decisions' },
    settings: { title: 'Settings', subtitle: 'Documents each kind of company must send' },
    team: { title: 'Team & Seats', subtitle: 'People, invitations and teams' },
    roles: { title: 'Roles & Permissions', subtitle: 'What each role can see and do' },
    security: { title: 'Account Security', subtitle: 'Two-step sign-in, devices and activity' },
  },
};

const ar: typeof en = {
  navLabel: 'القائمة الرئيسية',
  openMenu: 'فتح القائمة',
  closeMenu: 'إغلاق القائمة',
  skip: 'انتقل إلى المحتوى',
  signOut: 'تسجيل الخروج',
  areas: { admin: 'إدارة المنصة', developer: 'بوابة المطور', brokerage: 'بوابة شركة التسويق' },
  noAccessTitle: 'ليست لديك صلاحية',
  noAccess: 'اطلب الصلاحية من مدير شركتك إذا كنت تحتاج هذه الصفحة.',
  pages: {
    overview: { title: 'نظرة عامة على المنصة', subtitle: 'الشركات والتوثيق' },
    verification: { title: 'طلبات التوثيق', subtitle: 'شركات في انتظار القرار' },
    companies: { title: 'الشركات', subtitle: 'كل الشركات على المنصة' },
    company: { title: 'ملف الشركة', subtitle: 'البيانات والمستندات والقرارات' },
    settings: { title: 'الإعدادات', subtitle: 'المستندات المطلوبة من كل نوع شركة' },
    team: { title: 'الفريق والمقاعد', subtitle: 'الموظفون والدعوات والفرق' },
    roles: { title: 'الأدوار والصلاحيات', subtitle: 'ما يراه ويفعله كل دور' },
    security: { title: 'أمان الحساب', subtitle: 'الدخول بخطوتين والأجهزة والنشاط' },
  },
};

export const portalCopy = { en, ar };
export type PageId = keyof typeof en.pages;
