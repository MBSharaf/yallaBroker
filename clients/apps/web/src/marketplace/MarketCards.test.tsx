import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, marketplace, SavedTargetKind } from '@yallabroker/core';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { HeartButton, useSavedIds } from './MarketCards';

vi.mock('../portal/permissions', () => ({ usePermissions: () => ({ can: () => true }) }));

function Heart() {
  return <HeartButton targetKind={SavedTargetKind.Unit} targetId="u-1" name="PL-101" isSaved={useSavedIds().has('u-1')} />;
}
const heart = () => screen.getByRole('button', { name: /PL-101/ });

beforeEach(() => void vi.spyOn(marketplace, 'saved').mockResolvedValue({ projects: [], units: [] }));

it('fills the heart before the server answers', async () => {
  const save = vi.spyOn(marketplace, 'save').mockReturnValue(new Promise(() => undefined));
  renderApp(<Heart />);
  await userEvent.click(heart());
  await waitFor(() => expect(heart()).toHaveAttribute('aria-pressed', 'true'));
  expect(save).toHaveBeenCalledWith(SavedTargetKind.Unit, 'u-1');
});

it('empties it again when the server refuses, and says why', async () => {
  let refuse: () => void = () => undefined;
  vi.spyOn(marketplace, 'save').mockReturnValue(new Promise((_resolve, reject) => (refuse = () => reject(new ApiError('offline', 503)))));
  renderApp(<Heart />);
  await userEvent.click(heart());
  await waitFor(() => expect(heart()).toHaveAttribute('aria-pressed', 'true'));
  refuse();
  await waitFor(() => expect(heart()).toHaveAttribute('aria-pressed', 'false'));
  expect(document.querySelector('.yb-toasts')?.textContent).not.toBe('');
});
