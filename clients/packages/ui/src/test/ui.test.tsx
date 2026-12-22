import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { cn, ErrorBoundary, GlassButton, LocaleProvider, LocaleToggle, useLocale } from '../index';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.lang = 'en';
});

it('switches language, direction and the saved choice together', async () => {
  render(
    <LocaleProvider>
      <LocaleToggle />
    </LocaleProvider>,
  );
  expect(document.documentElement).toHaveAttribute('dir', 'ltr');

  await userEvent.click(screen.getByRole('button', { name: 'العربية' }));

  expect(document.documentElement).toHaveAttribute('lang', 'ar');
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  expect(localStorage.getItem('yb-locale')).toBe('ar');
  expect(screen.getByRole('button', { name: 'English' })).toBeVisible();
});

it('restores the saved language', () => {
  localStorage.setItem('yb-locale', 'ar');
  render(<LocaleProvider>content</LocaleProvider>);
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
});

it('refuses useLocale outside its provider', () => {
  const Orphan = () => useLocale().locale;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => render(<Orphan />)).toThrow(/LocaleProvider/);
});

it('does not fire a disabled button', async () => {
  const onClick = vi.fn();
  render(
    <GlassButton disabled onClick={onClick}>
      Save
    </GlassButton>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onClick).not.toHaveBeenCalled();
});

it('merges conflicting Tailwind classes and custom theme radii cleanly with cn()', () => {
  expect(cn('text-emerald-deep text-sm', 'text-danger')).toBe('text-sm text-danger');
  expect(cn('text-ink px-4', 'text-white px-6')).toBe('text-white px-6');
  expect(cn('rounded-btn', 'rounded-full')).toBe('rounded-full');
  expect(cn('rounded-card', 'rounded-panel')).toBe('rounded-panel');
  expect(cn('flex', false, undefined, 'gap-2')).toBe('flex gap-2');
});

it('catches render errors in ErrorBoundary and recovers on retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let shouldThrow = true;

  function FlakyPanel() {
    if (shouldThrow) throw new Error('Simulated render failure');
    return <p>Recovered content</p>;
  }

  render(
    <LocaleProvider>
      <ErrorBoundary homeHref="/">
        <FlakyPanel />
      </ErrorBoundary>
    </LocaleProvider>,
  );

  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByText('Something went wrong')).toBeVisible();

  shouldThrow = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(screen.getByText('Recovered content')).toBeVisible();
});
