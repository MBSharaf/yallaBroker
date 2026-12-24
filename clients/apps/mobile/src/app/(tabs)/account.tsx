import { useQuery } from '@tanstack/react-query';
import { auth, formatAgo } from '@yallabroker/core';
import { accountCopy, publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../../session/locale';
import { useCurrentUser, useHasMenu, useSession } from '../../session/session';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function AccountScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const t = accountCopy[locale].security;
  const user = useCurrentUser();
  const hasMenu = useHasMenu();
  const { signOut } = useSession();
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: auth.sessions });
  const revoke = useAction(auth.revokeSession, { refresh: [['sessions']] });

  return (
    <Screen
      tab={hasMenu ? 'more' : 'main'}
      title={tr('Account Security', 'أمان الحساب')}
      subtitle={[user.data?.fullName, user.data?.companyName ?? user.data?.platformRole].filter(Boolean).join(' · ')}
      action={<LocaleButton />}
      onRefresh={sessions.refetch}
      refreshing={sessions.isRefetching}
    >
      <MfaCard enabled={user.data?.mfaEnabled ?? false} />
      <Card>
        <Txt look="heading">{t.sessions}</Txt>
        {revoke.error && <Notice tone="danger">{revoke.error}</Notice>}
        <QueryView query={sessions}>
          {(items) =>
            items.map((session) => (
              <View key={session.deviceId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Txt bold look="small">{t.platforms[session.clientPlatform] ?? session.deviceName}</Txt>
                  <Txt look="small" color={colors.slate600}>{formatAgo(session.lastSeenAtUtc, locale)}</Txt>
                </View>
                {session.isCurrentSession ? (
                  <Pill tone="success" label={t.current} />
                ) : (
                  <Button small variant="glass" label={t.end} disabled={revoke.busy} onPress={() => revoke.run(session.deviceId)} />
                )}
              </View>
            ))
          }
        </QueryView>
      </Card>
      <Button variant="glass" label={publicPagesCopy[locale].links.help} onPress={() => router.push('/help')} />
      {__DEV__ && <Button variant="glass" label={tr('Open design preview', 'افتح معاينة التصميم')} onPress={() => router.push('/preview')} />}
      <Button variant="danger" label={tr('Sign Out', 'تسجيل الخروج')} onPress={() => void signOut()} />
    </Screen>
  );
}

function MfaCard({ enabled }: { enabled: boolean }) {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const { signOut } = useSession();
  const [key, setKey] = useState<string>();
  const [code, setCode] = useState('');
  const start = useAction(auth.beginMfaSetup, { onDone: (setup) => setKey(setup.manualEntryKey) });
  // The API ends every session when this changes.
  const enable = useAction(() => auth.enableMfa(code), { onDone: () => void signOut() });
  const error = start.error ?? enable.error;
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
        <Txt look="heading">{t.security.mfa}</Txt>
        <Pill tone={enabled ? 'success' : 'neutral'} label={enabled ? t.security.mfaOn : t.security.mfaOff} />
      </View>
      <Txt look="small" color={colors.slate600}>{t.security.mfaText}</Txt>
      {error && <Notice tone="danger">{error}</Notice>}
      {!enabled && !key && <Button label={t.security.mfaStart} busy={start.busy} onPress={() => start.run()} />}
      {key && (
        <>
          <Txt look="small">{t.security.mfaManual}:</Txt>
          <Txt code bold selectable>{key}</Txt>
          <Field code label={t.code} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Txt look="small" color={colors.slate600}>{t.security.mfaRestart}</Txt>
          <Button label={t.verify} busy={enable.busy} disabled={code.length !== 6} onPress={() => enable.run()} />
        </>
      )}
    </Card>
  );
}
