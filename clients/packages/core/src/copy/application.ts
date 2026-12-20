import { CompanyStatus } from '../auth';

interface StatusCopy {
  label: string;
  title: string;
  text: string;
}

const en = {
  pageTitle: 'My Application',
  signOut: 'Sign Out',
  security: 'Account security',
  back: 'Back to my application',
  status: {
    [CompanyStatus.Pending]: {
      label: 'Waiting for review',
      title: 'We Have Your Application',
      text: 'Our team reviews new companies within 24 hours. This page updates by itself.',
    },
    [CompanyStatus.UnderReview]: {
      label: 'Under review',
      title: 'We Are Reviewing Your Company',
      text: 'A specialist is checking your documents now. This page updates by itself.',
    },
    [CompanyStatus.Rejected]: {
      label: 'Not approved',
      title: 'Your Application Needs Changes',
      text: '',
    },
  } as Record<number, StatusCopy | undefined>,
  missingTitle: 'Some Documents Are Missing',
  missingText: 'We cannot start the review until every required document is here.',
  reason: 'Reason',
  final: 'This decision is final. Contact us if you think it is a mistake.',
  documents: 'Documents',
  received: 'Received',
  missing: 'Missing',
  optional: 'Optional',
  sent: 'Document received.',
  details: 'Company Details',
  contactPersonName: 'Contact Person',
  resubmit: 'Send Application Again',
  resubmitted: 'We have your updated application.',
};

const ar: typeof en = {
  pageTitle: 'طلبي',
  signOut: 'تسجيل الخروج',
  security: 'أمان الحساب',
  back: 'العودة إلى طلبي',
  status: {
    [CompanyStatus.Pending]: {
      label: 'في انتظار المراجعة',
      title: 'استلمنا طلبك',
      text: 'يراجع فريقنا الشركات الجديدة خلال 24 ساعة. هذه الصفحة تتحدث تلقائيًا.',
    },
    [CompanyStatus.UnderReview]: {
      label: 'قيد المراجعة',
      title: 'نراجع شركتك الآن',
      text: 'يفحص أحد المختصين مستنداتك الآن. هذه الصفحة تتحدث تلقائيًا.',
    },
    [CompanyStatus.Rejected]: {
      label: 'لم تتم الموافقة',
      title: 'طلبك يحتاج إلى تعديل',
      text: '',
    },
  },
  missingTitle: 'بعض المستندات ناقصة',
  missingText: 'لا يمكننا بدء المراجعة قبل وصول كل المستندات المطلوبة.',
  reason: 'السبب',
  final: 'هذا القرار نهائي. تواصل معنا إذا كنت ترى أنه خطأ.',
  documents: 'المستندات',
  received: 'تم الاستلام',
  missing: 'ناقص',
  optional: 'اختياري',
  sent: 'استلمنا المستند.',
  details: 'بيانات الشركة',
  contactPersonName: 'الشخص المسؤول',
  resubmit: 'إعادة إرسال الطلب',
  resubmitted: 'استلمنا طلبك المعدّل.',
};

export const applicationCopy = { en, ar };
