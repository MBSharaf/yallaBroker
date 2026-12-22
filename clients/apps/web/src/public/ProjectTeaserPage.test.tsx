import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CompanyType } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { ProjectTeaserPage } from './ProjectTeaserPage';

const server = startApiServer();
const PROJECT = { name: 'Palm Crest', developerName: 'Palm Homes', type: 1, city: 'Cairo', district: 'New Cairo', fromPrice: 4_500_000 };
const visitor = http.get(apiPath('/auth/me'), () => problem(401, 'UNAUTHENTICATED'));
const open = () => renderApp(<ProjectTeaserPage />, { path: '/p/:projectId', at: '/p/pr-1' });

it('shows a visitor the project and the way to register', async () => {
  server.use(visitor, http.get(apiPath('/public/projects/pr-1'), () => HttpResponse.json(PROJECT)));
  open();
  expect(await screen.findByRole('heading', { name: 'Palm Crest' })).toBeInTheDocument();
  expect(screen.getByText('EGP').parentElement).toHaveTextContent('EGP 4,500,000');
  expect(screen.getByRole('link', { name: 'Register your company for free' })).toHaveAttribute('href', '/apply?role=brokerage');
});

it('says that a removed project is not available', async () => {
  server.use(visitor, http.get(apiPath('/public/projects/pr-1'), () => problem(404, 'PROJECT_NOT_FOUND')));
  open();
  expect(await screen.findByRole('heading', { name: 'This project is not available' })).toBeInTheDocument();
});

it('offers another try when the server fails', async () => {
  server.use(visitor, http.get(apiPath('/public/projects/pr-1'), () => problem(503, 'UNAVAILABLE')));
  open();
  const retry = await screen.findByRole('button', { name: 'Try again' });
  server.use(http.get(apiPath('/public/projects/pr-1'), () => HttpResponse.json(PROJECT)));
  await userEvent.click(retry);
  expect(await screen.findByRole('heading', { name: 'Palm Crest' })).toBeInTheDocument();
});

it('takes an approved brokerage straight to the marketplace', async () => {
  server.use(
    http.get(apiPath('/auth/me'), () => HttpResponse.json({ ...COMPANY_USER, companyType: CompanyType.Brokerage })),
    http.get(apiPath('/public/projects/pr-1'), () => HttpResponse.json(PROJECT)),
  );
  open();
  expect(await screen.findByText('Went to /portal/marketplace/projects/pr-1')).toBeInTheDocument();
});
