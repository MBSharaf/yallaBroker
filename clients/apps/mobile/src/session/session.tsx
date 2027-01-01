import { useQuery, useQueryClient } from '@tanstack/react-query';
import { auth, homeAreaOf, type CurrentUser, type LoginOutcomeResponse } from '@yallabroker/core';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { within } from '../notifications/within';
import { forgetPushDevice, unregisterPushDevice } from './pushDevice';
import { clearSession, configureMobileApi, loadSession, saveSession } from './tokens';

interface SessionValue {
  /** False until the stored session has been read. */
  ready: boolean;
  signedIn: boolean;
  signIn: (session: LoginOutcomeResponse) => Promise<void>;
  signOut: () => Promise<void>;
}

/** Signing out works without internet too: the server hears about it only if it answers in this time. */
const SIGN_OUT_LIMIT_MS = 5_000;

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  // Nothing of the last account may stay on the phone, on sign-out or when it is ended remotely.
  const forget = useCallback(async () => {
    await Promise.all([clearSession(), forgetPushDevice()]);
    queryClient.clear();
    setSignedIn(false);
  }, [queryClient]);

  useEffect(() => {
    configureMobileApi(() => void forget());
    void loadSession().then((found) => {
      setSignedIn(found);
      setReady(true);
    });
  }, [forget]);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      signedIn,
      signIn: async (session) => {
        await saveSession(session);
        queryClient.clear();
        setSignedIn(true);
      },
      signOut: async () => {
        let left = false;
        const tellServer = async () => {
          await unregisterPushDevice().catch(() => undefined);
          // Too late: the next person may already be signed in, and this would sign them out.
          if (!left) await auth.logout();
        };
        await within(SIGN_OUT_LIMIT_MS, tellServer()).catch(() => undefined);
        left = true;
        await forget();
      },
    }),
    [ready, signedIn, queryClient, forget],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}

/** Only an approved company has the menu, and the pages behind it. */
export function useHasMenu() {
  const { data } = useCurrentUser();
  return data !== undefined && homeAreaOf(data) === 'workspace';
}

export function useCurrentUser() {
  const { signedIn } = useSession();
  return useQuery<CurrentUser>({ queryKey: ['me'], queryFn: auth.me, enabled: signedIn });
}
