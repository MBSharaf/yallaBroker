import { CompanyType, homeAreaOf } from '@yallabroker/core';
import { Redirect, Tabs } from 'expo-router';
import FileCheck from 'lucide-react-native/icons/file-check';
import FolderKanban from 'lucide-react-native/icons/folder-kanban';
import House from 'lucide-react-native/icons/house';
import ListChecks from 'lucide-react-native/icons/list-checks';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Users from 'lucide-react-native/icons/users';
import { useTr } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { useTabOptions } from '../../ui/useTabOptions';

/** One set of tabs. Each kind of user sees only the ones that belong to them. */
export default function TabsLayout() {
  const tr = useTr();
  const options = useTabOptions();
  const user = useCurrentUser();
  if (!user.data) return <Redirect href="/" />;
  const area = homeAreaOf(user.data);
  const developer = area === 'workspace' && user.data.companyType === CompanyType.Developer ? undefined : null;
  const only = (tabArea: typeof area) => (area === tabArea ? undefined : null);

  return (
    <Tabs screenOptions={options}>
      <Tabs.Screen name="verification" options={{ href: only('admin'), title: tr('KYC', 'التوثيق'), tabBarIcon: ({ color }) => <ListChecks color={color} /> }} />
      <Tabs.Screen name="application" options={{ href: only('application'), title: tr('Application', 'طلبي'), tabBarIcon: ({ color }) => <FileCheck color={color} /> }} />
      <Tabs.Screen name="overview" options={{ href: developer, title: tr('Overview', 'نظرة عامة'), tabBarIcon: ({ color }) => <House color={color} /> }} />
      <Tabs.Screen name="projects" options={{ href: developer, title: tr('Projects', 'المشروعات'), tabBarIcon: ({ color }) => <FolderKanban color={color} /> }} />
      <Tabs.Screen name="team" options={{ href: only('workspace'), title: tr('Team', 'الفريق'), tabBarIcon: ({ color }) => <Users color={color} /> }} />
      <Tabs.Screen name="account" options={{ title: tr('Account', 'حسابي'), tabBarIcon: ({ color }) => <ShieldCheck color={color} /> }} />
    </Tabs>
  );
}
