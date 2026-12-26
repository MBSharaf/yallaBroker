import type { Locale } from '../errors';
import type { PlanFeature } from '../team';

interface UpgradeCopy {
  title: string;
  action: string;
  askOwner: string;
  /** What the feature is, and the smallest plan that holds it. */
  text: Record<PlanFeature, string>;
}

const en: UpgradeCopy = {
  title: 'Upgrade your plan',
  action: 'See the plans',
  askOwner: 'Ask the account owner to upgrade it.',
  text: {
    commissions: 'Commission tracking starts from the Growth plan. What you saved before is kept.',
    vip_partners: 'Your own VIP partners start from the Growth plan.',
    reports: 'Reports are not in your plan. Developers get them from Growth, and brokerages from Pro.',
    team_supervision: 'Following your team’s work starts from the Pro plan.',
    custom_permissions: 'Custom permissions start from the Business plan. The ready-made roles work on every plan.',
  },
};

const ar: UpgradeCopy = {
  title: 'رقّي باقتك',
  action: 'شوف الباقات',
  askOwner: 'اطلب من صاحب الحساب يرقّيها.',
  text: {
    commissions: 'نظام العمولات من أول باقة نمو. واللي سجلته قبل كده محفوظ.',
    vip_partners: 'شركاء VIP بتوعك من أول باقة نمو.',
    reports: 'التقارير مش في باقتك. للمطورين من أول باقة نمو، ولشركات التسويق من أول باقة برو.',
    team_supervision: 'متابعة شغل الفريق من أول باقة برو.',
    custom_permissions: 'الصلاحيات اللي على مقاسك من أول باقة بيزنس. الأدوار الجاهزة شغالة في كل الباقات.',
  },
};

export const upgradeCopy: Record<Locale, UpgradeCopy> = { en, ar };
