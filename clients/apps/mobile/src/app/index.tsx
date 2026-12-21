import { CompanyType, homeAreaOf, type CurrentUser } from '@yallabroker/core';
import { Redirect } from 'expo-router';
import { useCurrentUser, useSession } from '../session/session';
import { Button } from '../ui/Button';
import { QueryView, Screen } from '../ui/Screen';
import { useTr } from '../session/locale';

const HOME = { admin: '/verification', application: '/application', workspace: '/broker-home' } as const;
const homeOf = (user: CurrentUser) => {
  const area = homeAreaOf(user);
  return area === 'workspace' && user.companyType === CompanyType.Developer ? '/overview' : HOME[area];
};

/** Where the app starts, and where it returns after signing in or out. */
export default function Start() {
  const tr = useTr();
  const { signedIn, signOut } = useSession();
  const user = useCurrentUser();
  if (!signedIn) return <Redirect href="/sign-in" />;
  return (
    <Screen title="YallaBroker">
      <QueryView query={user}>{(data) => <Redirect href={homeOf(data)} />}</QueryView>
      {user.isError && <Button variant="danger" label={tr('Sign Out', 'تسجيل الخروج')} onPress={() => void signOut()} />}
    </Screen>
  );
}
