import { CompanyType, resolveUrl } from '@yallabroker/core';
import { router } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import BadgeCheck from 'lucide-react-native/icons/badge-check';
import Bell from 'lucide-react-native/icons/bell';
import BellRing from 'lucide-react-native/icons/bell-ring';
import BookOpen from 'lucide-react-native/icons/book-open';
import Bot from 'lucide-react-native/icons/bot';
import Building2 from 'lucide-react-native/icons/building-2';
import ChartColumn from 'lucide-react-native/icons/chart-column';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Clock from 'lucide-react-native/icons/clock';
import CreditCard from 'lucide-react-native/icons/credit-card';
import Crown from 'lucide-react-native/icons/crown';
import ExternalLink from 'lucide-react-native/icons/external-link';
import Globe from 'lucide-react-native/icons/globe';
import Headset from 'lucide-react-native/icons/headset';
import Heart from 'lucide-react-native/icons/heart';
import KeyRound from 'lucide-react-native/icons/key-round';
import LifeBuoy from 'lucide-react-native/icons/life-buoy';
import LogOut from 'lucide-react-native/icons/log-out';
import Megaphone from 'lucide-react-native/icons/megaphone';
import Percent from 'lucide-react-native/icons/percent';
import Rocket from 'lucide-react-native/icons/rocket';
import ScrollText from 'lucide-react-native/icons/scroll-text';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Target from 'lucide-react-native/icons/target';
import Users from 'lucide-react-native/icons/users';
import Wallet from 'lucide-react-native/icons/wallet';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useCurrentUser, useSession } from '../../session/session';
import { Avatar } from '../../ui/Avatar';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Grid } from '../../ui/Grid';
import { LocaleButton, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

interface Item {
  label: string;
  icon: LucideIcon;
  to: string;
  /** Hides the row from an employee without it. The API checks again. */
  needs?: string;
  /** A page that only the website has. It opens in the browser of the phone. */
  onSite?: boolean;
}

/** Everything that is not in the bar, in the groups of the website's menu. */
export default function MenuScreen() {
  const tr = useTr();
  const user = useCurrentUser().data;
  const { signOut } = useSession();
  const { can } = usePermissions();
  const isDeveloper = user?.companyType === CompanyType.Developer;

  const work: Item[] = isDeveloper
    ? [
        { label: tr('Unit holds', 'حجز الوحدات'), icon: Clock, to: '/holds', needs: 'units.view' },
        { label: tr('Commissions', 'العمولات'), icon: Wallet, to: '/commissions', needs: 'commissions.view' },
        { label: tr('Client rules', 'قواعد العملاء'), icon: SlidersHorizontal, to: '/client-rules', needs: 'leads.rules.manage' },
      ]
    : [
        { label: tr('My reminders', 'تذكيراتي'), icon: BellRing, to: '/follow-ups', needs: 'pipeline.leads.view' },
        { label: tr('Unit holds', 'حجز الوحدات'), icon: Clock, to: '/holds', needs: 'pipeline.leads.view' },
        { label: tr('Move clients', 'نقل عملاء'), icon: Users, to: '/move-clients', needs: 'pipeline.clients.move' },
        { label: tr('My commissions', 'عمولاتي'), icon: Wallet, to: '/commissions', needs: 'pipeline.commissions.view' },
        { label: tr('Saved', 'المحفوظات'), icon: Heart, to: '/saved', needs: 'marketplace.saved.manage' },
      ];
  const projects: Item[] = isDeveloper
    ? [
        { label: tr('Offers', 'العروض'), icon: Percent, to: '/offers', needs: 'units.view' },
        { label: tr('Price approvals', 'موافقات الأسعار'), icon: BadgeCheck, to: '/price-approvals', needs: 'units.price.edit' },
        { label: tr('Posts', 'المنشورات'), icon: Megaphone, to: '/posts', needs: 'posts.view' },
        { label: tr('Companies & VIP', 'الشركات وVIP'), icon: Crown, to: '/partners', needs: 'visibility.vip_partners.manage' },
      ]
    : [];
  const results: Item[] = [
    { label: tr('Reports', 'التقارير'), icon: ChartColumn, to: '/reports', needs: 'reports.view' },
    { label: tr('Targets', 'الأهداف'), icon: Target, to: '/targets', needs: 'reports.view' },
    { label: tr('Files & Answers', 'الملفات والإجابات'), icon: BookOpen, to: '/knowledge', needs: isDeveloper ? 'knowledge.view' : 'marketplace.view' },
  ];
  const company: Item[] = [
    { label: tr('Company Profile', 'ملف الشركة'), icon: Building2, to: isDeveloper ? '/profile' : '/brokerage/profile', needs: 'company.profile.view' },
    { label: tr('Team', 'الفريق'), icon: Users, to: '/team', needs: 'team.view' },
    { label: tr('Company log', 'سجل الشركة'), icon: ScrollText, to: '/company-log', needs: 'audit.company.view' },
    { label: tr('Plan & Billing', 'الاشتراك'), icon: CreditCard, to: '/plans', needs: 'billing.manage' },
  ];
  const mine: Item[] = [
    { label: tr('Notifications', 'الإشعارات'), icon: Bell, to: '/notifications' },
    { label: tr('Account Security', 'أمان الحساب'), icon: ShieldCheck, to: '/account' },
    { label: tr('Support', 'الدعم'), icon: Headset, to: '/support' },
    { label: tr('Help & policies', 'المساعدة والسياسات'), icon: LifeBuoy, to: '/help' },
  ];
  // Work that is done once in a while, on pages made for a wide screen. They open on a phone too.
  const site: Item[] = [
    ...(isDeveloper
      ? [
          { label: tr('Assistant settings', 'إعدادات المساعد'), icon: Bot, to: '/portal/chat/agent-settings', needs: 'chat.agent_settings.manage', onSite: true },
          { label: tr('My adverts', 'إعلاناتي'), icon: Rocket, to: '/portal/ads', needs: 'billing.manage', onSite: true },
        ]
      : [{ label: tr('Communities', 'المجتمعات'), icon: Globe, to: '/portal/communities', needs: 'marketplace.view', onSite: true }]),
    { label: tr('Permissions', 'الصلاحيات'), icon: KeyRound, to: '/portal/roles', needs: 'roles.view', onSite: true },
  ];
  const groups = [
    { title: tr('Clients & Deals', 'العملاء والصفقات'), items: work },
    { title: tr('Projects', 'المشروعات'), items: projects },
    { title: tr('Results', 'النتايج'), items: results },
    { title: tr('Company & Team', 'شركتي والفريق'), items: company },
    { title: tr('My Account', 'حسابي'), items: mine },
    { title: tr('Opens on the website', 'بتفتح في الموقع'), items: site },
  ]
    .map((group) => ({ ...group, items: group.items.filter(({ needs }) => !needs || can(needs)) }))
    .filter(({ items }) => items.length > 0);

  return (
    <Screen wide tab="main" title={tr('Menu', 'القائمة')}>
      <Card hero style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={user?.fullName ?? ''} size={48} />
        <View style={{ flex: 1 }}>
          <Txt bold>{user?.fullName ?? ''}</Txt>
          <Txt look="small" color={colors.slate600}>{user?.companyName ?? ''}</Txt>
        </View>
        <LocaleButton />
      </Card>
      <Grid>
        {groups.map(({ title, items }) => (
          <Card key={title} style={{ gap: 2 }}>
            <Txt look="small" bold color={colors.slate600}>{title}</Txt>
            {items.map((item) => <Row key={item.to} {...item} />)}
          </Card>
        ))}
      </Grid>
      <Button variant="danger" icon={LogOut} label={tr('Sign Out', 'تسجيل الخروج')} onPress={() => void signOut()} />
    </Screen>
  );
}

function Row({ label, icon: Icon, to, onSite = false }: Item) {
  const { rtl } = useLocale();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => (onSite ? void Linking.openURL(resolveUrl(to)) : router.push(to as never))} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.tile }]}>
      <View style={styles.icon}><Icon size={19} /></View>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      {onSite ? <ExternalLink size={16} color={colors.slate500} /> : <ChevronLeft size={18} color={colors.slate500} style={rtl ? undefined : { transform: [{ scaleX: -1 }] }} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tile },
});
