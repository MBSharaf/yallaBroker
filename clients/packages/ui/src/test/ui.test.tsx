import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { House, Inbox } from 'lucide-react';
import { expect, it, vi } from 'vitest';
import { AppShell, cn, ErrorBoundary, GlassButton, LocaleProvider, LocaleToggle, useLocale } from '../index';

const home = { id: 'home', label: 'Home', href: '/home', icon: House };
const inbox = { id: 'inbox', label: 'Inbox', href: '/inbox', icon: Inbox, badge: 3 };
const items = [home, inbox];

function renderShell(activeId = 'home') {
  const onNavigate = vi.fn();
  const onSearch = vi.fn();
  render(
    <LocaleProvider>
      <AppShell
        brand={{ name: 'YallaBroker' }}
        nav={{ label: 'Main', items, activeId, onNavigate }}
        topbar={{ title: 'Overview', search: { label: 'Search', placeholder: '', onSearch } }}
        labels={{ openMenu: 'Open menu', closeMenu: 'Close menu', skipToContent: 'Skip' }}
      >
        content
      </AppShell>
    </LocaleProvider>,
  );
  return { onNavigate, onSearch };
}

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
  renderShell();
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
});

it('refuses useLocale outside its provider', () => {
  const Orphan = () => useLocale().locale;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => render(<Orphan />)).toThrow(/LocaleProvider/);
});

it('marks only the active item as the current page', () => {
  renderShell('inbox');
  expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Inbox');
});

it('navigates in-app on a plain click but leaves ctrl+click to the browser', () => {
  const { onNavigate } = renderShell();
  const link = screen.getByRole('link', { name: /Inbox/ });

  expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
  expect(onNavigate).not.toHaveBeenCalled();

  expect(fireEvent.click(link)).toBe(false);
  expect(onNavigate).toHaveBeenCalledWith(inbox);
});

it('closes the menu drawer after navigating from it', async () => {
  const { onNavigate } = renderShell();
  await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  const drawer = await screen.findByRole('dialog', { name: 'Main' });

  await userEvent.click(within(drawer).getByRole('link', { name: /Inbox/ }));

  expect(onNavigate).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('submits the trimmed search query', async () => {
  const { onSearch } = renderShell();
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), '  villa {Enter}');
  expect(onSearch).toHaveBeenCalledWith('villa');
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
