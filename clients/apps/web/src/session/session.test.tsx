import { useQuery } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActorType, api, CompanyStatus } from '@yallabroker/core';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { QueryView } from './QueryView';
import { destinationFor, RequireUser } from './session';

const server = startApiServer();

describe('destinationFor', () => {
  const admin = { ...COMPANY_USER, actorType: ActorType.PlatformAdmin };
  const applicant = { ...COMPANY_USER, companyStatus: CompanyStatus.Pending };

  it.each([
    ['a company', COMPANY_USER, null, '/portal'],
    ['an administrator', admin, null, '/admin'],
    ['an applicant', applicant, null, '/application'],
    ['a page of their own', COMPANY_USER, '/portal/team', '/portal/team'],
    ['a page of another area', COMPANY_USER, '/admin/companies', '/portal'],
    ['another site', COMPANY_USER, '//evil.example.com', '/portal'],
    ['another site with a backslash', COMPANY_USER, '/\\evil.example.com', '/portal'],
    ['a full address', COMPANY_USER, 'https://evil.example.com', '/portal'],
  ])('sends %s to the right page', (_, user, next, expected) => {
    expect(destinationFor(user, next)).toBe(expected);
  });
});

describe('RequireUser', () => {
  it('sends a visitor to sign in and remembers the page', async () => {
    server.use(http.get(apiPath('/auth/me'), () => problem(401, 'UNAUTHENTICATED')));
    renderApp(<RequireUser />, { path: '/portal/team', at: '/portal/team?tab=2' });
    expect(await screen.findByText('Went to /sign-in?next=%2Fportal%2Fteam%3Ftab%3D2')).toBeInTheDocument();
  });
});

function Names() {
  const query = useQuery({ queryKey: ['names'], queryFn: () => api.get<string[]>('/names') });
  return <QueryView query={query}>{(names) => <p>{names.join(', ')}</p>}</QueryView>;
}

describe('QueryView', () => {
  it('shows loading, then the error with its reference, then the data after a retry', async () => {
    server.use(http.get(apiPath('/names'), () => problem(500, 'UNEXPECTED', { correlationId: 'ref-77' })));
    renderApp(<Names />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(await screen.findByText(/Something went wrong on our side.*ref-77/)).toBeInTheDocument();

    server.use(http.get(apiPath('/names'), () => HttpResponse.json(['Salma', 'Omar'])));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Salma, Omar')).toBeInTheDocument();
  });
});
