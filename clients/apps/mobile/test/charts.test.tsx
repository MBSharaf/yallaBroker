import { render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { SalesPathChart, UnitsChart } from '../src/charts/business';
import { piecesOf, placeOf } from '../src/charts/parts';
import { LocaleProvider } from '../src/session/locale';

const parts = [{ label: 'a', value: 1, color: '#111111' }, { label: 'b', value: 0, color: '#222222' }, { label: 'c', value: 3, color: '#333333' }];
const units = { available: 30, reserved: 10, sold: 5, suspended: 0 };

afterEach(() => SecureStore.deleteItemAsync('yb-locale'));

it('fills the whole bar, from the left in English and from the right in Arabic', () => {
  expect(piecesOf(parts, false).map(({ label, x, width }) => [label, x, width])).toEqual([['a', '0%', '25%'], ['c', '25%', '75%']]);
  expect(piecesOf(parts, true).map(({ label, x, width }) => [label, x, width])).toEqual([['a', '75%', '25%'], ['c', '0%', '75%']]);
  expect(placeOf(0, 0.4, true)).toEqual({ x: '60%', width: '40%' });
  expect(piecesOf([], false)).toEqual([]);
});

it('says the units by status in words, for the eye and for a screen reader', async () => {
  await render(<LocaleProvider><UnitsChart units={units} /></LocaleProvider>);
  expect(screen.getByLabelText('Your units. Available: 30, Reserved: 10, Sold: 5')).toBeTruthy();
  expect(screen.getByText('Reserved')).toBeTruthy();
  expect(screen.getByText('10')).toBeTruthy();
});

it('speaks Arabic', async () => {
  await SecureStore.setItemAsync('yb-locale', 'ar');
  await render(<LocaleProvider><UnitsChart units={{ ...units, suspended: 2 }} /></LocaleProvider>);
  expect(await screen.findByLabelText('وحداتك. متاحة: 30، محجوزة: 10، اتباعت: 5، موقوفة: 2')).toBeTruthy();
});

it('explains an empty chart instead of drawing nothing', async () => {
  await render(<LocaleProvider><UnitsChart units={{ available: 0, reserved: 0, sold: 0, suspended: 0 }} /><SalesPathChart clients={0} deals={0} sold={0} /></LocaleProvider>);
  expect(screen.getByText('Add units to a project, and they show here.')).toBeTruthy();
  expect(screen.getByText('Nothing in this period yet.')).toBeTruthy();
  expect(screen.queryByRole('image')).toBeNull();
});

it('leaves out a value that the server did not send, and draws nothing without any', async () => {
  const missing = undefined as unknown as number;
  await render(<LocaleProvider><UnitsChart units={{ ...units, reserved: missing }} /><SalesPathChart clients={missing} deals={missing} sold={missing} /></LocaleProvider>);
  expect(screen.getByLabelText('Your units. Available: 30, Sold: 5')).toBeTruthy();
  expect(screen.getAllByRole('image')).toHaveLength(1);
});
