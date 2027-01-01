import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { act } from 'react';
import { Linking, StyleSheet } from 'react-native';
import example from '../../../../docs/n8n-drawings/result.example.json';
import { MasterPlanCard, UnitDrawingCard } from '../src/market/UnitDrawing';
import { LocaleProvider } from '../src/session/locale';
import type { UnitDrawing } from '@yallabroker/core';

const { box, rooms, doors, windows } = example.items[0] as unknown as { box: number[] } & NonNullable<UnitDrawing['plan']>;
const drawing: UnitDrawing = { url: 'https://files.example.com/page.jpg', width: 880, height: 1100, box, plan: { rooms, doors, windows } };
const show = (given: UnitDrawing) => render(<LocaleProvider><UnitDrawingCard drawing={given} /></LocaleProvider>);

it('shows the size of a room that is chosen, then the whole drawing again', async () => {
  await show(drawing);
  await fireEvent(screen.getByLabelText(/Drawing of the unit\./), 'layout', { nativeEvent: { layout: { width: 340, height: 420 } } });
  await fireEvent.press(screen.getAllByText('Bedroom 2').at(-1) ?? screen.getByText('Bedroom 2'));
  await waitFor(() => expect(screen.getByText('14.4 m²')).toBeTruthy());
  await fireEvent.press(screen.getByText('3D look'));
  await fireEvent.press(screen.getByText('Whole drawing'));
  await waitFor(() => expect(screen.getByText('Press any room')).toBeTruthy());
});

it('goes through every room by itself and stops at the whole drawing', async () => {
  jest.useFakeTimers();
  await show(drawing);
  await fireEvent.press(screen.getByText('Tour the unit'));
  await act(() => jest.advanceTimersByTime(2400));
  expect(screen.getByText('22.9 m²')).toBeTruthy();
  for (let i = 0; i < 11; i += 1) await act(() => jest.advanceTimersByTime(2400));
  expect(screen.getByText('Press any room')).toBeTruthy();
  expect(screen.getByText('Tour the unit')).toBeTruthy();
  jest.useRealTimers();
});

it('keeps the original, and shows only it when the drawing was not read well', async () => {
  const { unmount } = await show(drawing);
  await fireEvent.press(screen.getByText('Original'));
  expect(screen.getByLabelText('Original drawing from the developer')).toBeTruthy();
  await unmount();
  await show({ ...drawing, plan: null });
  expect(screen.getByLabelText('Original drawing from the developer')).toBeTruthy();
  expect(screen.queryByText('Interactive')).toBeNull();
});

it('opens the original in full, and keeps a very tall one short', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show({ ...drawing, plan: null, width: 1000, height: 1000, box: [100, 0, 200, 1000] });
  const original = screen.getByRole('link', { name: 'Original drawing from the developer' });
  expect(StyleSheet.flatten(original.props.style)).toMatchObject({ aspectRatio: 0.45 });
  await fireEvent.press(original);
  expect(open).toHaveBeenCalledWith('https://files.example.com/page.jpg');
});

it('offers no original when the page also shows other units, and nothing when there is no plan either', async () => {
  const { unmount } = await show({ ...drawing, url: null });
  expect(screen.getByText('Tour the unit')).toBeTruthy();
  expect(screen.queryByText('Original')).toBeNull();
  await unmount();
  await show({ ...drawing, url: null, plan: null });
  expect(screen.queryByText('Drawing of the unit')).toBeNull();
});

it('marks the building of the unit on the map', async () => {
  await render(<LocaleProvider><MasterPlanCard masterPlan={{ url: 'https://files.example.com/map.jpg', width: 1200, height: 800, x: 250, y: 500 }} building="B3" /></LocaleProvider>);
  expect(screen.getByText('Building B3 is here')).toBeTruthy();
});
