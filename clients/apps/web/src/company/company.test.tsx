import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import type { BusinessDetails } from '@yallabroker/core';
import { policies, POLICY_IDS } from '@yallabroker/core/copy';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { ContactList } from '../public/contacts';
import { ContactPage } from './ContactPage';
import { PolicyPage } from './PolicyPage';

const server = startApiServer();
const SEND = apiPath('/public/contact');

function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
const send = () => userEvent.click(screen.getByRole('button', { name: 'Send message' }));

it('sends the message and shows its reference number', async () => {
  const sent: unknown[] = [];
  server.use(
    http.post(SEND, async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({ reference: 'YB-1A2B3C4D' }, { status: 202 });
    }),
  );
  renderApp(<ContactPage />, { path: '/contact', at: '/contact?topic=billing' });
  fill({ 'Your name': ' Salma Adel ', 'Email': 'salma@example.com', 'Your message': 'We paid twice for one month.' });
  await send();

  expect(await screen.findByText('YB-1A2B3C4D')).toBeVisible();
  expect(sent).toEqual([
    { fullName: 'Salma Adel', email: 'salma@example.com', phoneNumber: null, companyName: null, topic: 'billing', message: 'We paid twice for one month.' },
  ]);
});

it('explains what is missing and sends nothing', async () => {
  renderApp(<ContactPage />, { path: '/contact' });
  fill({ 'Email': 'salma', 'Your message': 'hi' });
  await send();

  expect(await screen.findByText('This field is required.')).toBeVisible();
  expect(screen.getByText('Enter a valid email address.')).toBeVisible();
  expect(screen.getByText('Write at least 10 characters.')).toBeVisible();
});

it('keeps what was written when sending fails', async () => {
  server.use(http.post(SEND, () => problem(429, 'RATE_LIMITED')));
  renderApp(<ContactPage />, { path: '/contact' });
  fill({ 'Your name': 'Salma Adel', 'Email': 'salma@example.com', 'Your message': 'A long enough message.' });
  await send();

  expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  expect(screen.getByLabelText('Your message')).toHaveValue('A long enough message.');
});

it('shows only the business details that are filled in', () => {
  const none: BusinessDetails = {
    legalName: null, commercialRegisterNo: null, taxCardNo: null, address: null, email: null, phone: null, whatsapp: null,
  };
  const { unmount } = renderApp(<ContactList details={none} />);
  expect(screen.queryByRole('link')).toBeNull();
  unmount();

  renderApp(<ContactList details={{ ...none, email: 'hello@example.com', whatsapp: '+20 100 554 2191' }} />);
  expect(screen.getByRole('link', { name: /hello@example.com/ })).toHaveAttribute('href', 'mailto:hello@example.com');
  expect(screen.getByRole('link', { name: /WhatsApp.*2191/ })).toHaveAttribute('href', 'https://wa.me/201005542191');
});

it('puts a list below the sentence that introduces it', () => {
  renderApp(<PolicyPage policy="privacy" />, { path: '/privacy' });
  const intro = screen.getByText(/you can ask us to:$/);
  const item = screen.getByText('Correct or update it.');
  expect(intro.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('has every policy section in both languages', () => {
  const shape = (locale: 'en' | 'ar', id: (typeof POLICY_IDS)[number]) =>
    policies[id][locale].sections.map(({ text = [], items = [] }) => [text.length, items.length]);
  for (const id of POLICY_IDS) expect(shape('ar', id), id).toEqual(shape('en', id));
});
