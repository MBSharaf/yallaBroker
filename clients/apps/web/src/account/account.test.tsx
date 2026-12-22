import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test/renderApp';
import { apiPath, problem, startApiServer } from '../test/server';
import { COMPANY_USER } from '../test/user';
import { NewPasswordPage } from './NewPasswordPage';
import { SignInPage } from './SignInPage';

const server = startApiServer();
const signedIn = { requiresMfa: false, mfaChallengeToken: null, accessToken: null, refreshToken: null, user: COMPANY_USER };

async function submitSignIn(email = 'salma@example.com') {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), 'Str0ng!Passw0rd');
  await userEvent.click(screen.getByRole('button', { name: 'Sign In' }));
}

describe('SignInPage', () => {
  it('sends the email and password and opens the workspace', async () => {
    let sent: unknown;
    server.use(
      http.post(apiPath('/auth/login'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(signedIn);
      }),
    );
    renderApp(<SignInPage />, { path: '/sign-in' });
    await submitSignIn();

    expect(await screen.findByText('Went to /portal')).toBeInTheDocument();
    expect(sent).toMatchObject({ email: 'salma@example.com', password: 'Str0ng!Passw0rd' });
  });

  it('ignores a link that would send the user to another site', async () => {
    server.use(http.post(apiPath('/auth/login'), () => HttpResponse.json(signedIn)));
    renderApp(<SignInPage />, { path: '/sign-in', at: '/sign-in?next=//evil.example.com' });
    await submitSignIn();

    expect(await screen.findByText('Went to /portal')).toBeInTheDocument();
  });

  it('shows why the sign-in failed and keeps the typed email', async () => {
    server.use(http.post(apiPath('/auth/login'), () => problem(401, 'INVALID_CREDENTIALS')));
    renderApp(<SignInPage />, { path: '/sign-in' });
    await submitSignIn();

    expect(await screen.findByText('The email or password is not correct.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('salma@example.com');
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled();
  });

  it('asks for the code of an account with two-step sign-in before it opens anything', async () => {
    let sent: unknown;
    server.use(
      http.post(apiPath('/auth/login'), () => HttpResponse.json({ ...signedIn, requiresMfa: true, mfaChallengeToken: 'challenge-1', user: null })),
      http.post(apiPath('/auth/mfa/challenge'), async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(signedIn);
      }),
    );
    renderApp(<SignInPage />, { path: '/sign-in' });
    await submitSignIn();

    await userEvent.type(await screen.findByLabelText('6-digit code'), '123456');
    expect(screen.queryByText(/Went to/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Went to /portal')).toBeInTheDocument();
    expect(sent).toMatchObject({ mfaChallengeToken: 'challenge-1', mfaCode: '123456' });
  });
});

describe('NewPasswordPage', () => {
  it('refuses a weak password without asking the server', async () => {
    renderApp(<NewPasswordPage purpose="reset" />, { at: '/?token=t-1' });
    await userEvent.type(screen.getByLabelText('New password'), 'weakpassword');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByLabelText('New password')).toBeInvalid());
  });

  it('accepts an invitation with the token of its link', async () => {
    let sent: unknown;
    server.use(
      http.post(apiPath('/team/invitations/accept'), async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp(<NewPasswordPage purpose="invitation" />, { at: '/?token=t-2' });
    await userEvent.type(screen.getByLabelText('Password'), 'Str0ng!Passw0rd');
    await userEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(await screen.findByText('Your account is ready. Sign in to start.')).toBeInTheDocument();
    expect(sent).toMatchObject({ token: 't-2', password: 'Str0ng!Passw0rd' });
  });

  it('says that a link without a token is incomplete', () => {
    renderApp(<NewPasswordPage purpose="reset" />);
    expect(screen.getByText('This link is incomplete. Open it again from your email.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});
