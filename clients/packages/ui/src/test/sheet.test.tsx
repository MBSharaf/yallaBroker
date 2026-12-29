import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Modal } from '../index';

const wide = window.matchMedia;
afterEach(() => vi.stubGlobal('matchMedia', wide));
const phone = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));

const dialog = (onClose = vi.fn()) => (
  <Modal open onClose={onClose} title="Book a visit" closeLabel="Close">
    <input aria-label="Name" />
  </Modal>
);

it('comes up from the bottom on a phone, and closes', async () => {
  phone();
  const onClose = vi.fn();
  render(dialog(onClose));
  expect(await screen.findByRole('dialog', { name: 'Book a visit' })).toHaveClass('yb-sheet');
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('stays a dialog in the middle of a wide screen', async () => {
  render(dialog());
  expect(await screen.findByRole('dialog', { name: 'Book a visit' })).not.toHaveClass('yb-sheet');
});

it('keeps what was typed when the phone is turned', async () => {
  phone();
  const { rerender } = render(dialog());
  await userEvent.type(await screen.findByLabelText('Name'), 'Salma');
  vi.stubGlobal('matchMedia', wide);
  rerender(dialog());
  expect(screen.getByLabelText('Name')).toHaveValue('Salma');
});
