import { Tabs } from 'expo-router';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Zap from 'lucide-react-native/icons/zap';
import { useTr } from '../../session/locale';
import { TabBar } from '../../ui/TabBar';

/** Screen 08 of the design: the field broker's three tabs, with sample data until Phases 9 to 13. */
export default function PreviewLayout() {
  const tr = useTr();
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: tr('Inventory', 'المخزون'), tabBarIcon: ({ color }) => <LayoutGrid color={color} /> }} />
      <Tabs.Screen name="chat" options={{ title: tr('AI Chat', 'المساعد'), tabBarIcon: ({ color }) => <MessageSquare color={color} /> }} />
      <Tabs.Screen name="cils" options={{ title: 'CILs', tabBarIcon: ({ color }) => <Zap color={color} /> }} />
    </Tabs>
  );
}
