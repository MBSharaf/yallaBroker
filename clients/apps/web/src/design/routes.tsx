import type { RouteObject } from 'react-router';
import { AdminAdsScreen } from './AdminAdsScreen';
import { CilScreen } from './CilScreen';
import { DeveloperOverview } from './DeveloperOverview';
import { ImportScreen } from './ImportScreen';
import { InboxScreen } from './InboxScreen';
import { InventoryScreen } from './InventoryScreen';
import { ProjectScreen } from './ProjectScreen';
import { VipScreen } from './VipScreen';

export const designScreens: RouteObject[] = [
  { path: '/design/developer', element: <DeveloperOverview /> },
  { path: '/design/developer/import', element: <ImportScreen /> },
  { path: '/design/developer/inbox', element: <InboxScreen /> },
  { path: '/design/developer/vip', element: <VipScreen /> },
  { path: '/design/brokerage', element: <InventoryScreen /> },
  { path: '/design/brokerage/project', element: <ProjectScreen /> },
  { path: '/design/brokerage/cils', element: <CilScreen /> },
  { path: '/design/admin', element: <AdminAdsScreen /> },
];
