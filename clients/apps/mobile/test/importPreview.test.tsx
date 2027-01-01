import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { catalog, ImportRowKind, ImportStatus, type PriceSheetImport, type Project } from '@yallabroker/core';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ImportScreen from '../src/app/import/[projectId]';
import { LocaleProvider } from '../src/session/locale';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true }, useIsFocused: () => true, useLocalSearchParams: () => ({ projectId: 'p-1' }) }));
jest.mock('../src/ui/pickDocument', () => ({ pickDocument: () => Promise.resolve({ name: 'units.xlsx', type: 'application/octet-stream', uri: 'file:///units.xlsx', size: 10 }) }));

const preview = {
  id: 'i-1', projectId: 'p-1', fileName: 'units.xlsx', status: ImportStatus.PreviewReady, headers: ['a'], mapping: { code: 'a', price: 'a' }, newCount: 1, changedCount: 0, unchangedCount: 0, errorCount: 0, missingFromFileCount: 0,
  rows: [{ rowNumber: 2, kind: ImportRowKind.New, code: 'A-1', reopensUnit: false, errorCode: null, changes: [{ field: 'facesStreet', old: null, new: 'true' }, { field: 'paymentFrequency', old: null, new: '2' }] }],
};

it('shows a yes or no and a frequency of a sheet row in words', async () => {
  jest.spyOn(catalog, 'uploadPriceSheet').mockResolvedValue(preview as PriceSheetImport);
  jest.spyOn(catalog, 'project').mockResolvedValue({ name: 'Palm Crest' } as Project);
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false }, mutations: { gcTime: 0 } } })}>
        <LocaleProvider><ImportScreen /></LocaleProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  fireEvent.press(await screen.findByRole('button', { name: 'Upload Price Sheet' }));
  expect(await screen.findByText(/On a street: .*Yes/)).toBeTruthy();
  expect(screen.getByText(/Installments are paid: .*Quarterly/)).toBeTruthy();
});
