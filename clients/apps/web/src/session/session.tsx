import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, auth, homeAreaOf, type CurrentUser, type HomeArea } from '@yallabroker/core';
import { useCallback } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router';
import { QueryView } from './QueryView';

export const currentUserQuery = queryOptions({
  queryKey: ['me'],
  queryFn: auth.me,
  staleTime: 60_000,
  retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 1,
});

export const HOME_PATH: Record<HomeArea, string> = {
  admin: '/admin',
  workspace: '/portal',
  application: '/application',
};

/** Only same-site paths, so a crafted link cannot send a user elsewhere after sign-in. */
const isSafePath = (path: string | null): path is string => path !== null && /^\/(?![/\\])/.test(path);

export function destinationFor(user: CurrentUser, next: string | null) {
  const home = HOME_PATH[homeAreaOf(user)];
  return isSafePath(next) && (next.startsWith(home) || next.startsWith('/account')) ? next : home;
}

/** Layout route for signed-in pages. */
export function RequireUser() {
  const user = useQuery(currentUserQuery);
  const location = useLocation();

  if (user.error instanceof ApiError && user.error.status === 401) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  return (
    <QueryView query={user} fullPage>
      {(data) => <Outlet context={data} />}
    </QueryView>
  );
}

/** The signed-in user. Works only below `RequireUser`. */
export const useUser = () => useOutletContext<CurrentUser>();

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useCallback(async () => {
    // Leave even when the request fails: the user asked to be signed out of this screen.
    await auth.logout().catch(() => undefined);
    await navigate('/sign-in');
    queryClient.clear();
  }, [navigate, queryClient]);
}
