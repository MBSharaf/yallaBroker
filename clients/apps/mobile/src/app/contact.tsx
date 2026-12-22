import { contact, CONTACT_TOPICS, contactSchema, type ContactErrorKey, type ContactForm } from '@yallabroker/core';
import { publicPagesCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { View, type TextInputProps } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { LocaleButton, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const EMPTY: ContactForm = { fullName: '', email: '', phoneNumber: '', companyName: '', topic: 'sales', message: '' };
type Errors = Partial<Record<keyof ContactForm, ContactErrorKey>>;

export default function ContactScreen() {
  const { locale } = useLocale();
  const { contact: t, links } = publicPagesCopy[locale];
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [reference, setReference] = useState<string>();
  const send = useAction(contact.send, {
    onDone: (receipt) => {
      setValues(EMPTY);
      setReference(receipt.reference);
    },
  });

  const submit = () => {
    const checked = contactSchema.safeParse(values);
    if (checked.success) {
      setErrors({});
      send.run(checked.data);
      return;
    }
    // The first problem of each field, as on the web.
    const found: Errors = {};
    for (const { path, message } of checked.error.issues) found[path[0] as keyof ContactForm] ??= message as ContactErrorKey;
    setErrors(found);
  };

  if (reference) {
    return (
      <Screen title={t.sentTitle} subtitle={t.sentText}>
        <Card>
          <Txt look="heading" code selectable>{reference}</Txt>
          <Button variant="glass" label={t.another} onPress={() => setReference(undefined)} />
        </Card>
        <Button label={links.back} onPress={() => router.back()} />
      </Screen>
    );
  }

  const field = (name: Exclude<keyof ContactForm, 'topic'>, input: TextInputProps & { code?: boolean } = {}) => {
    const error = errors[name];
    return (
      <Field
        {...input}
        label={t.fields[name]}
        value={values[name]}
        onChangeText={(text) => setValues((current) => ({ ...current, [name]: text }))}
        error={error && t.errors[error]}
        hint={name === 'message' ? t.warning : undefined}
      />
    );
  };

  return (
    <Screen title={t.title} subtitle={t.lead} action={<LocaleButton />}>
      <Card>
        <Txt look="small" bold>{t.fields.topic}</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel={t.fields.topic} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CONTACT_TOPICS.map((topic) => (
            <Button
              key={topic}
              small
              variant={values.topic === topic ? 'primary' : 'glass'}
              label={t.topics[topic]}
              accessibilityLabel={`${t.topics[topic]}${values.topic === topic ? ' ✓' : ''}`}
              onPress={() => setValues((current) => ({ ...current, topic }))}
            />
          ))}
        </View>
        {field('fullName', { autoComplete: 'name' })}
        {field('email', { code: true, keyboardType: 'email-address', autoComplete: 'email' })}
        {field('phoneNumber', { code: true, keyboardType: 'phone-pad', autoComplete: 'tel' })}
        {field('companyName')}
        {field('message', { multiline: true, maxLength: 4000, numberOfLines: 6, textAlignVertical: 'top' })}
        <Txt look="small" color={colors.slate600}>{`${t.privacy} ${links.privacyPolicy}.`}</Txt>
        <Button
          small
          variant="glass"
          label={links.privacyPolicy}
          onPress={() => router.push({ pathname: '/policy/[id]', params: { id: 'privacy' } })}
        />
      </Card>
      {send.error && <Notice tone="danger">{send.error}</Notice>}
      <Button label={t.send} busy={send.busy} onPress={submit} />
      <Button variant="glass" label={links.back} onPress={() => router.back()} />
    </Screen>
  );
}
