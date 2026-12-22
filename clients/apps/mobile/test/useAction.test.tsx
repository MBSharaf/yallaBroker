import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { FreshQueryClient } from '../src/session/FreshQueryClient';
import { LocaleProvider } from '../src/session/locale';
import { useAction } from '../src/session/useAction';

const client = new FreshQueryClient();
afterAll(() => client.clear());

let answerFirst: (text: string) => void = () => undefined;
const load = jest
  .fn<Promise<string>, []>()
  .mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)))
  .mockResolvedValue('after the change');

function Page() {
  const history = useQuery({ queryKey: ['history'], queryFn: load });
  const save = useAction(() => Promise.resolve(), { refresh: [['history']] });
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => save.run()}><Text>Save</Text></Pressable>
      <Text>{history.data ?? 'Loading'}</Text>
    </>
  );
}

test('data whose first load began before the change was saved is loaded again', async () => {
  await render(<QueryClientProvider client={client}><LocaleProvider><Page /></LocaleProvider></QueryClientProvider>);
  await fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
  // The slow first answer arrives only now, with what the server knew before the change.
  await act(async () => answerFirst('before the change'));
  expect(await screen.findByText('after the change')).toBeTruthy();
});
