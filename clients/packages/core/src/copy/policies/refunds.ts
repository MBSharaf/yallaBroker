import type { PolicyCopy } from './types';

export const refundPolicy: PolicyCopy = {
  en: {
    title: 'Refund and Cancellation Policy',
    summary:
      'You pay for a fixed period in advance, and nothing renews by itself. This page explains when a payment can be returned and how to ask.',
    sections: [
      {
        heading: 'When the service starts',
        text: [
          'YallaBroker is a digital service, so nothing is shipped. A plan or an add-on starts as soon as Paymob confirms the payment to us, usually within a few minutes. You can see the result on the billing page.',
          'A paid promotion starts after our team reviews the project and schedules the campaign.',
        ],
      },
      {
        heading: 'Cancelling a plan',
        text: [
          'There is no automatic renewal. To cancel, do not pay for another period. Your plan continues until the end of the period you paid for, and your data stays after that.',
        ],
      },
      {
        heading: 'When we return the full amount',
        items: [
          'You were charged twice for the same order.',
          'You were charged, but the plan or add-on did not start and we could not fix it.',
          'You were charged an amount different from the one shown before payment. In this case, you can choose to get back the difference only.',
          'You paid for a promotion and we refused it, or you cancelled it before it started.',
        ],
      },
      {
        heading: 'When we do not return the amount',
        items: [
          'The paid period has started and the service works, even if you did not use it.',
          'The promotion has already started.',
          'We suspended the account because it broke the Terms of Use.',
        ],
        text: ['This does not affect any right to a refund that the law gives you.'],
      },
      {
        heading: 'How to ask for a refund',
        text: [
          'Write to us within 14 days of the payment through the contact page and choose “Payments and refunds”. Include the company name, the payment date and the amount. Never send your card number.',
        ],
      },
      {
        heading: 'How the money returns',
        text: [
          'We return the money through Paymob to the same payment method. After we approve the refund, the time it takes to reach you depends on your bank or wallet.',
          'A full refund ends the plan or add-on that it paid for.',
        ],
      },
      {
        heading: 'Payments between companies',
        text: ['This policy covers only payments to YallaBroker. Unit prices, deposits and commissions are between the companies involved.'],
      },
    ],
  },
  ar: {
    title: 'سياسة الاسترجاع والإلغاء',
    summary:
      'تدفع مقدمًا عن فترة محددة، ولا يتجدد أي اشتراك تلقائيًا. توضح هذه الصفحة متى يمكن استرجاع المبلغ وكيف تطلبه.',
    sections: [
      {
        heading: 'متى تبدأ الخدمة',
        text: [
          'يلا بروكر خدمة رقمية، فلا يوجد شحن أو توصيل. تبدأ الباقة أو الإضافة بمجرد أن تؤكد لنا Paymob عملية الدفع، وعادةً خلال دقائق. وتظهر النتيجة في صفحة الباقات والدفع.',
          'يبدأ الترويج المدفوع بعد أن يراجع فريقنا المشروع ويحدد موعد الحملة.',
        ],
      },
      {
        heading: 'إلغاء الباقة',
        text: ['لا يوجد تجديد تلقائي. للإلغاء، لا تدفع عن فترة جديدة. تستمر باقتك حتى نهاية الفترة المدفوعة، وتبقى بياناتك بعدها.'],
      },
      {
        heading: 'متى نعيد المبلغ كاملًا',
        items: [
          'خُصم المبلغ مرتين لنفس الطلب.',
          'خُصم المبلغ، لكن الباقة أو الإضافة لم تبدأ ولم نتمكن من إصلاح المشكلة.',
          'خُصم مبلغ مختلف عن المبلغ المعروض قبل الدفع. ويمكنك هنا أن تختار استرجاع الفرق فقط.',
          'دفعت مقابل ترويج ورفضناه، أو ألغيته قبل أن يبدأ.',
        ],
      },
      {
        heading: 'متى لا نعيد المبلغ',
        items: [
          'بدأت الفترة المدفوعة والخدمة تعمل، حتى لو لم تستخدمها.',
          'بدأ الترويج بالفعل.',
          'أوقفنا الحساب بسبب مخالفة شروط الاستخدام.',
        ],
        text: ['لا يؤثر ذلك على أي حق في الاسترجاع يمنحه لك القانون.'],
      },
      {
        heading: 'كيف تطلب الاسترجاع',
        text: [
          'راسلنا خلال 14 يومًا من الدفع من صفحة «تواصل معنا» واختر «المدفوعات والاسترجاع». اكتب اسم الشركة وتاريخ الدفع والمبلغ. ولا ترسل رقم بطاقتك أبدًا.',
        ],
      },
      {
        heading: 'كيف يعود المبلغ',
        text: [
          'نعيد المبلغ عن طريق Paymob إلى نفس وسيلة الدفع. وبعد موافقتنا، تعتمد مدة وصوله على البنك أو المحفظة.',
          'الاسترجاع الكامل ينهي الباقة أو الإضافة التي دُفع المبلغ مقابلها.',
        ],
      },
      {
        heading: 'المدفوعات بين الشركات',
        text: ['تشمل هذه السياسة المدفوعات إلى يلا بروكر فقط. أما أسعار الوحدات والمقدمات والعمولات فهي بين الشركات المعنية.'],
      },
    ],
  },
};
