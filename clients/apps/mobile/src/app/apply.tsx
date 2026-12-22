import {
  applicationSchema,
  auth,
  onboarding,
  type ApplicationForm,
  type CompanyRole,
  type ErrorKey,
} from '@yallabroker/core';
import { onboardingCopy, publicPagesCopy, type PolicyId } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useLocale } from '../session/locale';
import { useSession } from '../session/session';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { LocaleButton, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

type FieldName = Exclude<keyof ApplicationForm, 'role' | 'hasGoeic'>;

const ACCOUNT: FieldName[] = ['ownerFullName', 'ownerEmail', 'ownerPassword', 'officialEmail', 'address'];
const COMPANY: FieldName[] = ['legalName', 'commercialRegisterNo', 'taxCardNo', 'phoneNumber'];
const CODES: FieldName[] = ['ownerEmail', 'ownerPassword', 'officialEmail', 'commercialRegisterNo', 'taxCardNo', 'phoneNumber', 'goeicRegistryNo'];
const KEYBOARD: Partial<Record<FieldName, 'email-address' | 'phone-pad'>> = {
  ownerEmail: 'email-address',
  officialEmail: 'email-address',
  phoneNumber: 'phone-pad',
};

const EMPTY = Object.fromEntries([...ACCOUNT, ...COMPANY, 'goeicRegistryNo'].map((name) => [name, ''])) as Record<FieldName, string>;

/** Registers the company and signs in. The documents are sent from the application screen next. */
export default function ApplyScreen() {
  const { locale } = useLocale();
  const t = onboardingCopy[locale];
  const session = useSession();
  const [role, setRole] = useState<CompanyRole>('developer');
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<FieldName, ErrorKey>>>({});
  const brokerage = role === 'brokerage';

  const register = useAction(async () => {
    await onboarding.register({ ...values, role, goeicRegistryNo: brokerage ? values.goeicRegistryNo : null });
    await session.signIn(await auth.login(values.ownerEmail.trim(), values.ownerPassword, Platform.OS));
  });

  const submit = () => {
    const result = applicationSchema(brokerage).safeParse({ ...values, role, hasGoeic: brokerage });
    setErrors(Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path[0], issue.message])));
    if (result.success) register.run();
  };

  const field = (name: FieldName) => {
    const error = errors[name];
    return (
      <Field
        key={name}
        code={CODES.includes(name)}
        label={t.fields[name]}
        value={values[name]}
        onChangeText={(text) => setValues((current) => ({ ...current, [name]: text }))}
        error={error && t.errors[error]}
        hint={name === 'ownerPassword' ? t.passwordHint : name === 'ownerEmail' ? t.ownerEmailHint : undefined}
        secureTextEntry={name === 'ownerPassword'}
        keyboardType={KEYBOARD[name]}
      />
    );
  };

  return (
    <Screen title={t.companyHeading} subtitle={t.subtitle} action={<LocaleButton />}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.role} style={{ gap: 10 }}>
        {(['developer', 'brokerage'] as const).map((option) => (
          <Button
            key={option}
            variant={role === option ? 'primary' : 'glass'}
            label={t.roles[option].title}
            accessibilityLabel={`${t.roles[option].title}${role === option ? ' ✓' : ''}`}
            onPress={() => setRole(option)}
          />
        ))}
      </View>
      <Card>
        <Txt look="heading">{t.accountHeading}</Txt>
        {ACCOUNT.map(field)}
      </Card>
      <Card>
        <Txt look="heading">{t.steps[1]}</Txt>
        {COMPANY.map(field)}
        {brokerage && field('goeicRegistryNo')}
      </Card>
      {register.error && <Notice tone="danger">{register.error}</Notice>}
      <Consent />
      <Button label={t.next} busy={register.busy} onPress={submit} />
      <Button variant="glass" label={t.back} onPress={() => router.back()} />
    </Screen>
  );
}

function Consent() {
  const { locale } = useLocale();
  const { consent: t, links } = publicPagesCopy[locale];
  const policyLink = (id: PolicyId, label: string) => (
    <Txt
      look="small"
      bold
      color={colors.emeraldDeep}
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/policy/[id]', params: { id } })}
    >
      {label}
    </Txt>
  );
  return (
    <Txt look="small" color={colors.slate600}>
      {t.before} {policyLink('terms', links.policy.terms)} {t.and} {policyLink('privacy', links.privacyPolicy)}
      {t.after}
    </Txt>
  );
}
