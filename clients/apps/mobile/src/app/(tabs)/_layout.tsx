import { useQuery } from '@tanstack/react-query';
import { CompanyType, homeAreaOf, notificationsApi } from '@yallabroker/core';
import { Redirect, Tabs } from 'expo-router';
import Bell from 'lucide-react-native/icons/bell';
import Bookmark from 'lucide-react-native/icons/bookmark';
import Briefcase from 'lucide-react-native/icons/briefcase';
import Compass from 'lucide-react-native/icons/compass';
import FileCheck from 'lucide-react-native/icons/file-check';
import FolderKanban from 'lucide-react-native/icons/folder-kanban';
import House from 'lucide-react-native/icons/house';
import ListChecks from 'lucide-react-native/icons/list-checks';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Rocket from 'lucide-react-native/icons/rocket';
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
  const unread = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.unreadCount(),
    enabled: !!user.data,
    refetchInterval: 30_000,
  }).data?.unreadCount ?? 0;
  if (!user.data) return <Redirect href="/" />;
  const area = homeAreaOf(user.data);
  const developer = area === 'workspace' && user.data.companyType === CompanyType.Developer ? undefined : null;
  const brokerage = area === 'workspace' && user.data.companyType === CompanyType.Brokerage ? undefined : null;
  const only = (tabArea: typeof area) => (area === tabArea ? undefined : null);

  return (
    <Tabs screenOptions={options}>
      <Tabs.Screen name="verification" options={{ href: only('admin'), title: tr('KYC', 'التوثيق'), tabBarIcon: ({ color }) => <ListChecks color={color} /> }} />
      <Tabs.Screen name="admin-boost" options={{ href: only('admin'), title: tr('Boost', 'الحملات'), tabBarIcon: ({ color }) => <Rocket color={color} /> }} />
      <Tabs.Screen name="application" options={{ href: only('application'), title: tr('Application', 'طلبي'), tabBarIcon: ({ color }) => <FileCheck color={color} /> }} />
      <Tabs.Screen name="overview" options={{ href: developer, title: tr('Overview', 'نظرة عامة'), tabBarIcon: ({ color }) => <House color={color} /> }} />
      <Tabs.Screen name="projects" options={{ href: developer, title: tr('Projects', 'المشروعات'), tabBarIcon: ({ color }) => <FolderKanban color={color} /> }} />
      <Tabs.Screen name="broker-home" options={{ href: brokerage, title: tr('Home', 'الرئيسية'), tabBarIcon: ({ color }) => <House color={color} /> }} />
      <Tabs.Screen name="marketplace" options={{ href: brokerage, title: tr('Market', 'السوق'), tabBarIcon: ({ color }) => <Compass color={color} /> }} />
      <Tabs.Screen name="saved" options={{ href: brokerage, title: tr('Saved', 'المحفوظات'), tabBarIcon: ({ color }) => <Bookmark color={color} /> }} />
      <Tabs.Screen
        name="pipeline"
        options={{
          href: only('workspace'),
          title: tr('Pipeline', 'الأعمال'),
          tabBarIcon: ({ color }) => <Briefcase color={color} />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          href: only('workspace'),
          title: tr('Chat', 'المحادثات'),
          tabBarIcon: ({ color }) => <MessageSquare color={color} />,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          href: area === 'application' ? null : undefined,
          title: tr('Alerts', 'الإشعارات'),
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarIcon: ({ color }) => <Bell color={color} />,
        }}
      />
      <Tabs.Screen name="team" options={{ href: only('workspace'), title: tr('Team', 'الفريق'), tabBarIcon: ({ color }) => <Users color={color} /> }} />
      <Tabs.Screen name="account" options={{ title: tr('Account', 'حسابي'), tabBarIcon: ({ color }) => <ShieldCheck color={color} /> }} />
    </Tabs>
  );
}
