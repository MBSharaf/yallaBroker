import { zodResolver } from '@hookform/resolvers/zod';
import {
  contact,
  CONTACT_TOPICS,
  contactSchema,
  isContactTopic,
  type ContactErrorKey,
  type ContactForm as ContactValues,
} from '@yallabroker/core';
import { publicPagesCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { useAction } from '../session/useAction';

const isClosed = import.meta.env.VITE_SAMPLE_DATA === 'true';

/** `/contact?topic=billing` opens the form with that subject chosen. */
export function ContactForm() {
  const { locale } = useLocale();
  const { contact: t, links } = publicPagesCopy[locale];
  const topic = useSearchParams()[0].get('topic');
  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneNumber: '',
      companyName: '',
      topic: isContactTopic(topic) ? topic : 'sales',
      message: '',
    },
  });
  const [reference, setReference] = useState<string>();
  const send = useAction(contact.send, {
    onDone: (receipt) => {
      form.reset();
      setReference(receipt.reference);
    },
  });

  if (reference) {
    return (
      <div role="status">
        <h2 className="text-2xl font-extrabold">{t.sentTitle}</h2>
        <p className="mt-3 text-ink-soft">{t.sentText}</p>
        <p className="mt-1 text-xl font-extrabold tabular-nums">
          <bdi dir="ltr">{reference}</bdi>
        </p>
        <GlassButton variant="glass" className="mt-6" onClick={() => setReference(undefined)}>
          {t.another}
        </GlassButton>
      </div>
    );
  }

  const field = (name: keyof ContactValues) => {
    const error = form.formState.errors[name]?.message as ContactErrorKey | undefined;
    return { ...form.register(name), label: t.fields[name], error: error && t.errors[error] };
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void form.handleSubmit((values) => send.run(values))(event)}
      className="flex flex-col gap-5"
    >
      {isClosed && <Notice tone="gold">{t.notOpen}</Notice>}
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField {...field('fullName')} autoComplete="name" />
        <TextField {...field('email')} type="email" dir="ltr" autoComplete="email" />
        <TextField {...field('phoneNumber')} type="tel" dir="ltr" autoComplete="tel" />
        <TextField {...field('companyName')} autoComplete="organization" />
      </div>
      <SelectField
        {...form.register('topic')}
        label={t.fields.topic}
        options={CONTACT_TOPICS.map((value) => ({ value, label: t.topics[value] }))}
      />
      <TextField
        {...field('message')}
        hint={t.warning}
        maxLength={4000}
        render={<textarea rows={6} className="h-auto! py-3" />}
      />
      {send.error && <Notice tone="danger">{send.error}</Notice>}
      <p className="text-sm text-ink-soft">
        {t.privacy}{' '}
        <Link to="/privacy" className="font-semibold text-emerald-deep hover:underline">
          {links.privacyPolicy}
        </Link>
        .
      </p>
      <GlassButton type="submit" disabled={send.busy || isClosed} className="self-start max-sm:w-full">
        {send.busy ? t.sending : t.send}
      </GlassButton>
    </form>
  );
}
