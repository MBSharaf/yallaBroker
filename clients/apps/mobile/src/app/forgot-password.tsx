import { auth } from '@yallabroker/core';
import { accountCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Screen } from '../ui/Screen';

export default function ForgotPasswordScreen() {
  const { locale } = useLocale();
  const t = accountCopy[locale];
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const send = useAction(() => auth.forgotPassword(email.trim()), { onDone: () => setSent(true) });
  return (
    <Screen title={t.forgotTitle} subtitle={t.forgotText}>
      <Card>
        {send.error && <Notice tone="danger">{send.error}</Notice>}
        {sent ? (
          <Notice tone="success">{t.linkSent}</Notice>
        ) : (
          <>
            <Field code label={t.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" />
            <Button label={t.sendLink} busy={send.busy} disabled={!email.trim()} onPress={() => send.run()} />
          </>
        )}
        <Button variant="glass" label={t.backToSignIn} onPress={() => router.back()} />
      </Card>
    </Screen>
  );
}
