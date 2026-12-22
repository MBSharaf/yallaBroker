import { useQuery } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { useAction } from './useAction';

it('reloads data whose first load began before the change was saved', async () => {
  let answerFirst: (text: string) => void = () => undefined;
  const load = vi
    .fn<() => Promise<string>>()
    .mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)))
    .mockResolvedValue('after the change');

  function Page() {
    const history = useQuery({ queryKey: ['history'], queryFn: load });
    const save = useAction(() => Promise.resolve(), { refresh: [['history']] });
    return (
      <>
        <button onClick={() => save.run()}>Save</button>
        <p>{history.data ?? 'Loading'}</p>
      </>
    );
  }

  renderApp(<Page />);
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  // The slow first answer arrives only now, with what the server knew before the change.
  answerFirst('before the change');
  expect(await screen.findByText('after the change')).toBeVisible();
});
