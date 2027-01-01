import { CompanyType, homeAreaOf, type CurrentUser } from '@yallabroker/core';
import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { useCurrentUser, useSession } from '../session/session';
import { Button } from '../ui/Button';
import { QueryView, Screen } from '../ui/Screen';
import { useTr } from '../session/locale';

const HOME = { admin: '/verification', application: '/application', workspace: '/broker-home' } as const;
const homeOf = (user: CurrentUser) => {
  const area = homeAreaOf(user);
  return area === 'workspace' && user.companyType === CompanyType.Developer ? '/overview' : HOME[area];
};

const AGAIN_MS = 150;

/**
 * After a sign-out the router drops the pages of the account and comes here, without telling this page that it is open.
 * `Redirect` waits for that, so the phone stayed on a white page until somebody touched it. This one does not wait, and
 * it asks again, because the router ignores a move while it still drops the pages.
 */
function ToSignIn() {
  useEffect(() => {
    const leave = () => router.replace('/sign-in');
    const again = setInterval(leave, AGAIN_MS);
    leave();
    return () => clearInterval(again);
  }, []);
  return null;
}

/** Where the app starts, and where it returns after signing in or out. */
export default function Start() {
  const tr = useTr();
  const { signedIn, signOut } = useSession();
  const user = useCurrentUser();
  if (!signedIn) return <ToSignIn />;
  return (
    // Signing out is at the bottom, far from "try again", so that nobody presses it by mistake.
    <Screen title="YallaBroker" noBack footer={user.isError && <Button variant="glass" label={tr('Sign Out', 'تسجيل الخروج')} onPress={() => void signOut()} />}>
      <QueryView query={user}>{(data) => <Redirect href={homeOf(data)} />}</QueryView>
    </Screen>
  );
}
