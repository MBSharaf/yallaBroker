import { focusManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Text, type AppStateStatus } from 'react-native';
import { useFreshData } from '../src/session/useFreshData';

let mockPath = '/pipeline';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

const load = jest.fn();
function Deals() {
  useFreshData();
  const query = useQuery({ queryKey: ['deals'], queryFn: () => load() as Promise<string>, staleTime: 0 });
  return <Text>{query.data ?? 'loading'}</Text>;
}

let client: QueryClient;
let appStateChanged: (status: AppStateStatus) => void;
beforeEach(() => {
  client = new QueryClient();
  mockPath = '/pipeline';
  load.mockReset().mockResolvedValueOnce('no deals').mockResolvedValue('one deal');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appStateChanged = listener as typeof appStateChanged;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => {
  focusManager.setFocused(undefined);
  // Its timers would keep Jest open.
  client.clear();
});

const app = () => <QueryClientProvider client={client}><Deals /></QueryClientProvider>;

it('loads old data again when the person comes back to the app', async () => {
  await render(app());
  await waitFor(() => expect(screen.getByText('no deals')).toBeTruthy());
  await act(() => appStateChanged('background'));
  expect(load).toHaveBeenCalledTimes(1);
  await act(() => appStateChanged('active'));
  await waitFor(() => expect(screen.getByText('one deal')).toBeTruthy());
});

it('loads old data again when the person opens another screen', async () => {
  await render(app());
  await waitFor(() => expect(screen.getByText('no deals')).toBeTruthy());
  mockPath = '/saved';
  await screen.rerender(app());
  await waitFor(() => expect(screen.getByText('one deal')).toBeTruthy());
});
