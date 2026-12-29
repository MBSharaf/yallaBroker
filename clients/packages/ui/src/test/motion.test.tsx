import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GlassButton, RollingNumber } from '../index';

const calm = window.matchMedia;
afterEach(() => vi.stubGlobal('matchMedia', calm));

it('shows the plain number to someone who asked for less motion', () => {
  const { container } = render(<RollingNumber>1,284</RollingNumber>);
  expect(container.innerHTML).toBe('1,284');
});

it('rolls the digits when they come into view, and keeps one readable number for screen readers', () => {
  let show: () => void = () => undefined;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      show = () => callback([{ isIntersecting: true }]);
    }
    observe = vi.fn();
    disconnect = vi.fn();
  });
  const { container } = render(<RollingNumber>45 units</RollingNumber>);
  const wheels = () => [...container.querySelectorAll<HTMLElement>('.yb-digit')].map((digit) => digit.style.getPropertyValue('--d'));

  expect(screen.getByText('45 units')).toHaveClass('sr-only');
  expect(wheels()).toEqual(['0', '0']);
  act(() => show());
  expect(wheels()).toEqual(['4', '5']);
});

it('puts the waiting dots only on the button that was pressed', async () => {
  const buttons = (busy: boolean) => (
    <>
      <GlassButton busy={busy}>Accept</GlassButton>
      <GlassButton busy={busy}>Refuse</GlassButton>
    </>
  );
  const { rerender } = render(buttons(false));
  const accept = screen.getByRole('button', { name: 'Accept' });
  const refuse = screen.getByRole('button', { name: 'Refuse' });
  await userEvent.click(accept);
  rerender(buttons(true));
  expect(accept).toBeDisabled();
  expect(refuse).toBeDisabled();
  expect(accept.querySelector('.yb-dots')).not.toBeNull();
  expect(refuse.querySelector('.yb-dots')).toBeNull();

  rerender(buttons(false));
  rerender(buttons(true));
  expect(accept.querySelector('.yb-dots')).toBeNull();
});
