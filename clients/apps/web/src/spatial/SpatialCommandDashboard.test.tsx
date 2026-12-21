import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider, ThemeProvider } from '@yallabroker/ui';
import { Bot, Building2, Crown, Lock, Unlock } from 'lucide-react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { PINTEREST_ARCHITECTURE } from './demoMedia';
import { SpatialCommandDashboard } from './SpatialCommandDashboard';

it('renders Spatial Architectural Command Dashboard with real photography, switches tabs, and opens hotspot telemetry popovers', async () => {
  const onAction = vi.fn();

  render(
    <ThemeProvider>
      <LocaleProvider>
        <MemoryRouter>
          <SpatialCommandDashboard
            stageTitle="Palm Crest Residences"
            stageSubtitle="New Cairo · Live Studio"
            floorTabs={[
              { id: 'floor1', label: 'Exterior & Pool' },
              { id: 'floor2', label: 'Residences & VIP' },
              { id: 'terrace', label: 'Luxury Interiors' },
            ]}
            stageSlides={[
              {
                id: 'floor1',
                imageUrl: PINTEREST_ARCHITECTURE.villaHeroTwilight,
                alt: 'Modern villa exterior',
                caption: 'Palm Crest East · New Cairo',
              },
              {
                id: 'floor2',
                imageUrl: PINTEREST_ARCHITECTURE.compoundWarmLouvers,
                alt: 'Residences facade',
                caption: 'Units & VIP Controls',
              },
              {
                id: 'terrace',
                imageUrl: PINTEREST_ARCHITECTURE.interiorPenthouseCove,
                alt: 'Luxury interior',
                caption: 'Penthouse Lounge',
              },
            ]}
            topSectionLabel="Active Projects"
            topSectionCount={4}
            projectCards={[
              {
                id: 'p-1',
                title: 'Palm Crest Phase 1',
                subtitle: '34 avail · New Cairo',
                imageUrl: PINTEREST_ARCHITECTURE.villaHeroTwilight,
                active: true,
                accent: 'sky',
                onToggle: vi.fn(),
                onOpen: vi.fn(),
              },
            ]}
            bottomSectionLabel="Live Controls"
            bottomSectionCount={2}
            frostedControls={[
              {
                id: 'c-1',
                title: 'Available Inventory',
                subtitle: '34 / 50 units',
                metricLabel: '8 reserved',
                gaugeValue: 68,
                gaugeTone: 'mint',
                primaryAction: { label: 'Open', icon: <Unlock className="size-3.5" />, onClick: vi.fn() },
                secondaryAction: { label: 'Lock', icon: <Lock className="size-3.5" />, onClick: vi.fn() },
              },
            ]}
            hotspots={[
              {
                id: 'ai',
                tone: 'lime',
                label: 'AI Concierge',
                metric: '6 active chats',
                detail: 'Instant AI responses active.',
                actionLabel: 'Open Live Chat',
                onAction,
                icon: <Bot className="size-4" />,
              },
              {
                id: 'vip',
                tone: 'lavender',
                label: 'VIP Deals',
                metric: '12 deals',
                detail: 'VIP partner flow.',
                actionLabel: 'Inspect Deals',
                onAction: vi.fn(),
                icon: <Crown className="size-4" />,
              },
              {
                id: 'inv',
                tone: 'mint',
                label: 'Inventory Pool',
                metric: '34 units',
                detail: 'Live price sync.',
                actionLabel: 'Manage Units',
                onAction: vi.fn(),
                icon: <Building2 className="size-4" />,
              },
            ]}
            inspectorEyebrow="Palm Crest"
            inspectorTitle="Developer Command"
            membersLabel="Members"
            members={[{ id: 'm-1', name: 'Ahmed Nabil', role: 'Owner' }]}
            activityLabel="Activity"
            timelineEvents={[
              {
                id: 'e-1',
                timeLabel: '09:30',
                title: 'PC-104 · Palm Crest',
                detail: 'Price updated to EGP 12,400,000',
                highlighted: true,
              },
            ]}
            emptyTimelineText="No recent activity."
          />
        </MemoryRouter>
      </LocaleProvider>
    </ThemeProvider>,
  );

  expect(screen.getByText('Palm Crest Residences')).toBeVisible();
  expect(screen.getByText('Developer Command')).toBeVisible();
  expect(screen.getByText('68%')).toBeVisible();
  expect(screen.getByText('PC-104 · Palm Crest')).toBeVisible();

  const floor2Tab = screen.getByRole('tab', { name: 'Residences & VIP' });
  await userEvent.click(floor2Tab);
  expect(floor2Tab).toHaveAttribute('aria-selected', 'true');

  const aiHotspot = screen.getByRole('button', { name: /AI Concierge/ });
  await userEvent.click(aiHotspot);
  expect(screen.getByText('Instant AI responses active.')).toBeVisible();

  await userEvent.click(screen.getByRole('button', { name: 'Open Live Chat' }));
  expect(onAction).toHaveBeenCalledOnce();
});
