import { auth, type LoginOutcomeResponse } from '@yallabroker/core';
import { accountCopy, publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { useLocale } from '../session/locale';
import { useSession } from '../session/session';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { LocaleButton, Screen } from '../ui/Screen';

const DEVICE_NAME = Platform.OS === 'ios' ? 'iPhone' : 'Android';

export default function SignInScreen() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const session = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<string>();

  const onDone = (result: LoginOutcomeResponse) => {
    if (result.mfaChallengeToken) setChallenge(result.mfaChallengeToken);
    else void session.signIn(result);
  };
  const signIn = useAction(() => auth.login(email.trim(), password, DEVICE_NAME), { onDone });
  const verify = useAction(() => auth.completeMfa(challenge ?? '', code, DEVICE_NAME), { onDone });

  if (challenge) {
    return (
      <Screen title={t.mfaTitle} subtitle={t.mfaText}>
        <Card>
          {verify.error && <Notice tone="danger">{verify.error}</Notice>}
          <Field
            code
            label={t.code}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <Button label={t.verify} busy={verify.busy} disabled={code.length !== 6} onPress={() => verify.run()} />
          <Button
            variant="glass"
            label={t.startOver}
            onPress={() => {
              setChallenge(undefined);
              setCode('');
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title={t.signIn} subtitle={t.signInText} action={<LocaleButton />}>
      <Card>
        {signIn.error && <Notice tone="danger">{signIn.error}</Notice>}
        <Field code label={t.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="username" />
        <Field code label={t.password} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" />
        <Button label={t.signIn} busy={signIn.busy} disabled={!email.trim() || !password} onPress={() => signIn.run()} />
        <Button variant="glass" label={t.forgot} onPress={() => router.push('/forgot-password')} />
      </Card>
      <Button variant="glass" label={`${t.noAccount} ${t.apply}`} onPress={() => router.push('/apply')} />
      <Button
        variant="glass"
        label={locale === 'ar' ? 'عرض الباقات والأسعار' : 'View Subscription Plans'}
        onPress={() => router.push('/plans')}
      />
      <Button variant="glass" label={publicPagesCopy[locale].links.help} onPress={() => router.push('/help')} />
    </Screen>
  );
}
