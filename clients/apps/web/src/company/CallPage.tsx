import { zodResolver } from '@hookform/resolvers/zod';
import { contact, contactSchema, type ContactErrorKey, type ContactForm as ContactValues } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { Phone } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation } from 'react-router';
import type { CallStart } from '../landing/sections';
import { ClosedNote } from '../public/contacts';
import { Field, Select } from '../public/Field';
import { isClosed } from '../public/pages';
import { buttonLook } from '../public/parts';
import { SentView } from '../public/SentView';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { useAction } from '../session/useAction';
import { companyCopy } from './companyCopy';

const TIMES = ['any', 'morning', 'afternoon'] as const;
type Time = (typeof TIMES)[number];

/** A call request is a message with a phone number, so the number is a must here. */
const callSchema = contactSchema.extend({ phoneNumber: contactSchema.shape.phoneNumber.min(1, 'required' satisfies ContactErrorKey) });

export function CallPage() {
  const { locale } = useLocale();
  const { call: t, errors, sending } = companyCopy[locale];
  const started = useLocation().state as CallStart | null;
  const [time, setTime] = useState<Time>('any');
  const [reference, setReference] = useState<string>();
  const form = useForm<ContactValues>({
    resolver: zodResolver(callSchema),
    defaultValues: {
      fullName: started?.fullName ?? '',
      phoneNumber: started?.phoneNumber ?? '',
      email: '',
      companyName: '',
      topic: 'sales',
      // The real text is written when the form is sent, in the language of that moment.
      message: t.message(t.times.any),
    },
  });
  const send = useAction(contact.send, { onDone: (receipt) => setReference(receipt.reference) });

  const field = (name: keyof typeof t.fields) => {
    const error = form.formState.errors[name]?.message as ContactErrorKey | undefined;
    return { ...form.register(name), label: t.fields[name], error: error && errors[error] };
  };
  const submit = form.handleSubmit((values) => send.run({ ...values, message: t.message(t.times[time]) }));

  return (
    <SiteFrame title={t.title}>
      {reference ? (
        <SentView reference={reference} />
      ) : (
        <PageHead title={t.title} tone="lime" lead={t.lead} view="front">
          <form noValidate aria-label={t.send} className="pub-box pub-form is-one" onSubmit={(event) => void submit(event)}>
            {isClosed && <ClosedNote />}
            <Field {...field('fullName')} autoComplete="name" />
            <Field {...field('phoneNumber')} type="tel" dir="ltr" autoComplete="tel" placeholder="01" />
            <Field {...field('email')} type="email" dir="ltr" autoComplete="email" placeholder="name@company.com" />
            <Field {...field('companyName')} autoComplete="organization" />
            <Select
              label={t.when}
              value={time}
              onChange={(event) => setTime(event.target.value as Time)}
              options={TIMES.map((value) => ({ value, label: t.times[value] }))}
            />
            {send.error && (
              <p role="alert" className="pub-note is-bad">
                {send.error}
              </p>
            )}
            <button type="submit" disabled={send.busy || isClosed} className={buttonLook()}>
              <Phone aria-hidden className="pub-icon" />
              {send.busy ? sending : t.send}
            </button>
          </form>
        </PageHead>
      )}
    </SiteFrame>
  );
}
