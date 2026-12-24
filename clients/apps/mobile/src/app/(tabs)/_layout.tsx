import { CompanyType, homeAreaOf } from '@yallabroker/core';
import { Redirect, Tabs } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import Bell from 'lucide-react-native/icons/bell';
import Compass from 'lucide-react-native/icons/compass';
import FileCheck from 'lucide-react-native/icons/file-check';
import FolderKanban from 'lucide-react-native/icons/folder-kanban';
import House from 'lucide-react-native/icons/house';
import ListChecks from 'lucide-react-native/icons/list-checks';
import Menu from 'lucide-react-native/icons/menu';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Rocket from 'lucide-react-native/icons/rocket';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Users from 'lucide-react-native/icons/users';
import { ActivityIndicator, View, type ColorValue } from 'react-native';
import { WaitingChatPopup } from '../../chat/WaitingChatPopup';
import { useTr } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { TabBar } from '../../ui/TabBar';
import { colors } from '../../ui/theme';

/** A tab with an icon is in the bar. One without it opens from the menu. */
const tab = (shown: boolean, title: string, Icon: LucideIcon) => ({
  title,
  href: shown ? undefined : null,
  tabBarIcon: shown ? ({ color }: { color: ColorValue }) => <Icon size={21} color={color} /> : undefined,
});

/** One set of tabs. Each kind of user sees only the ones that belong to them. */
export default function TabsLayout() {
  const tr = useTr();
  const user = useCurrentUser();
  // A notification can open a tab before the user is known: going to the start screen would lose its page.
  if (user.isPending) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.canvas }}>
        <ActivityIndicator accessibilityLabel={tr('Loading', 'جارٍ التحميل')} color={colors.emeraldDeep} />
      </View>
    );
  }
  if (!user.data) return <Redirect href="/" />;
  const area = homeAreaOf(user.data);
  const company = area === 'workspace';
  const developer = company && user.data.companyType === CompanyType.Developer;
  const brokerage = company && user.data.companyType === CompanyType.Brokerage;
  const admin = area === 'admin';

  return (
    <>
      <Tabs backBehavior="history" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }} tabBar={(props) => <TabBar {...props} />}>
        <Tabs.Screen name="verification" options={tab(admin, tr('Companies', 'الشركات'), ListChecks)} />
        <Tabs.Screen name="admin-boost" options={tab(admin, tr('Adverts', 'الإعلانات'), Rocket)} />
        <Tabs.Screen name="application" options={tab(area === 'application', tr('Application', 'طلبي'), FileCheck)} />
        <Tabs.Screen name="overview" options={tab(developer, tr('Home', 'الرئيسية'), House)} />
        <Tabs.Screen name="projects" options={tab(developer, tr('Projects', 'المشروعات'), FolderKanban)} />
        <Tabs.Screen name="broker-home" options={tab(brokerage, tr('Home', 'الرئيسية'), House)} />
        <Tabs.Screen name="marketplace" options={tab(brokerage, tr('Market', 'السوق'), Compass)} />
        <Tabs.Screen name="pipeline" options={tab(company, tr('Clients', 'العملاء'), Users)} />
        <Tabs.Screen name="chat" options={tab(company, tr('Chats', 'المحادثات'), MessageSquare)} />
        <Tabs.Screen name="notifications" options={tab(admin, tr('Alerts', 'الإشعارات'), Bell)} />
        <Tabs.Screen name="account" options={tab(!company, tr('Account', 'حسابي'), ShieldCheck)} />
        <Tabs.Screen name="menu" options={tab(company, tr('Menu', 'القائمة'), Menu)} />
        <Tabs.Screen name="saved" options={{ href: null }} />
        <Tabs.Screen name="team" options={{ href: null }} />
      </Tabs>
      {developer && <WaitingChatPopup />}
    </>
  );
}
