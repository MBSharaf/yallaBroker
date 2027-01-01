import { fireEvent, render, screen } from '@testing-library/react-native';
import { type ComponentProps } from 'react';
import { View } from 'react-native';
import { LocaleProvider } from '../src/session/locale';
import { TabBar } from '../src/ui/TabBar';

const WAITING = 'المحادثات، 2 محتاجة رد';
const navigateToTab = jest.fn();

function bar(open: number, badge?: number) {
  const routes = [{ key: 'home', name: 'overview' }, { key: 'chat', name: 'chat' }];
  const tabBarIcon = () => <View />;
  const props = {
    state: { index: open, routes },
    descriptors: {
      home: { options: { title: 'الرئيسية', tabBarIcon } },
      chat: { options: { title: 'المحادثات', tabBarIcon, ...(badge !== undefined && { tabBarBadge: badge, tabBarAccessibilityLabel: WAITING }) } },
    },
    emitter: { emit: () => ({ defaultPrevented: false }) },
    navigateToTab,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  } as unknown as ComponentProps<typeof TabBar>;
  return <LocaleProvider><TabBar {...props} /></LocaleProvider>;
}

it('shows how many chats wait, and says it', async () => {
  await render(bar(0, 2));
  expect(screen.getByText('2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: WAITING }));
  expect(navigateToTab).toHaveBeenCalledWith('chat');
});

it('keeps the number while the section is open', async () => {
  await render(bar(1, 2));
  expect(screen.getByText('2')).toBeTruthy();
  expect(screen.getByRole('tab', { name: WAITING, selected: true })).toBeTruthy();
});

it('shows no number when nothing waits, and stays short for a large one', async () => {
  await render(bar(0));
  expect(screen.getByRole('tab', { name: 'المحادثات' })).toBeTruthy();
  expect(screen.queryByText('0')).toBeNull();
  await screen.rerender(bar(0, 140));
  expect(screen.getByText('99+')).toBeTruthy();
});
