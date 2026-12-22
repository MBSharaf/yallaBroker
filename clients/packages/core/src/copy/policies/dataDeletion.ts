import type { PolicyCopy } from './types';

export const dataDeletionPolicy: PolicyCopy = {
  en: {
    title: 'Account and Data Deletion',
    summary: 'You can ask us to close an account or delete personal data at any time. A person on our team handles each request.',
    sections: [
      {
        heading: 'If you are an employee',
        text: [
          'Ask your company’s administrator to remove your account. Your access ends on the website and the mobile app immediately.',
          'If you cannot reach the administrator, write to us from the email of your account.',
        ],
      },
      {
        heading: 'If you own the company account',
        text: [
          'Write to us from the owner’s email to close the whole company account. We confirm the request with you before we do anything, because closing ends access for all employees.',
          'Download the reports you need first.',
        ],
      },
      {
        heading: 'If a brokerage registered you as a client',
        text: ['Ask the brokerage to delete your data, or write to us with your phone number and the name of the company, if you know it.'],
      },
      {
        heading: 'How to send the request',
        text: ['Open the contact page, choose “Privacy and personal data”, and write what you want us to delete. We may ask you to prove your identity.'],
      },
      {
        heading: 'What we delete and what we keep',
        items: [
          'We delete or hide personal data that we no longer need.',
          'We keep payment records, deal records and the log of important changes for as long as the law requires, or while a dispute is open.',
          'Records that belong to another company, such as a deal it took part in, stay with that company.',
        ],
        text: ['We tell you when the request is complete, and what we had to keep.'],
      },
    ],
  },
  ar: {
    title: 'حذف الحساب والبيانات',
    summary: 'يمكنك أن تطلب إغلاق حساب أو حذف بيانات شخصية في أي وقت، ويتولى كل طلب شخص من فريقنا.',
    sections: [
      {
        heading: 'إذا كنت موظفًا',
        text: [
          'اطلب من مدير حساب شركتك إزالة حسابك. ينتهي وصولك إلى الموقع وتطبيق الموبايل فورًا.',
          'إذا لم تتمكن من الوصول إلى المدير، راسلنا من بريد حسابك.',
        ],
      },
      {
        heading: 'إذا كنت مالك حساب الشركة',
        text: [
          'راسلنا من بريد المالك لإغلاق حساب الشركة بالكامل. نؤكد الطلب معك قبل أي خطوة، لأن الإغلاق ينهي وصول كل الموظفين.',
          'نزّل التقارير التي تحتاجها أولًا.',
        ],
      },
      {
        heading: 'إذا سجلتك شركة تسويق كعميل',
        text: ['اطلب من شركة التسويق حذف بياناتك، أو راسلنا برقم هاتفك واسم الشركة إن كنت تعرفه.'],
      },
      {
        heading: 'كيف ترسل الطلب',
        text: ['افتح صفحة «تواصل معنا»، واختر «الخصوصية والبيانات الشخصية»، واكتب ما تريد حذفه. قد نطلب منك إثبات هويتك.'],
      },
      {
        heading: 'ماذا نحذف وبماذا نحتفظ',
        items: [
          'نحذف أو نخفي البيانات الشخصية التي لم نعد نحتاجها.',
          'نحتفظ بسجلات الدفع والصفقات وسجل التغييرات المهمة للمدة التي يحددها القانون، أو طوال وجود نزاع قائم.',
          'السجلات التي تخص شركة أخرى، مثل صفقة شاركت فيها، تبقى لدى هذه الشركة.',
        ],
        text: ['نبلغك عند اكتمال الطلب، وبما اضطررنا إلى الاحتفاظ به.'],
      },
    ],
  },
};
