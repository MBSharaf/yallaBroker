import { useQuery, useQueryClient } from '@tanstack/react-query';
import { auth, homeAreaOf, type CurrentUser, type LoginOutcomeResponse } from '@yallabroker/core';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { unregisterMobilePushDevice } from './pushDevice';
import { clearSession, configureMobileApi, loadSession, saveSession } from './tokens';

interface SessionValue {
  /** False until the stored session has been read. */
  ready: boolean;
  signedIn: boolean;
  signIn: (session: LoginOutcomeResponse) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  // Nothing of the last account may stay on the phone, on sign-out or when it is ended remotely.
  const forget = useCallback(async () => {
    await clearSession();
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
        await unregisterMobilePushDevice();
        await auth.logout().catch(() => undefined);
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
