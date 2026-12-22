import { zodResolver } from '@hookform/resolvers/zod';
import {
  contact,
  CONTACT_TOPICS,
  contactSchema,
  isContactTopic,
  type ContactErrorKey,
  type ContactForm as ContactValues,
} from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { ClosedNote } from '../public/contacts';
import { Field, Select, TextArea } from '../public/Field';
import { isClosed } from '../public/pages';
import { buttonLook } from '../public/parts';
import { useAction } from '../session/useAction';
import { companyCopy } from './companyCopy';

/** `/contact?topic=billing` opens the form with that subject chosen. */
export function ContactForm({ onSent }: { onSent: (reference: string) => void }) {
  const { locale } = useLocale();
  const { contact: t, errors, sending } = companyCopy[locale];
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
  const send = useAction(contact.send, { onDone: ({ reference }) => onSent(reference) });

  const field = (name: keyof ContactValues) => {
    const error = form.formState.errors[name]?.message as ContactErrorKey | undefined;
    return { ...form.register(name), label: t.fields[name], error: error && errors[error] };
  };

  return (
    <form
      noValidate
      aria-label={t.form}
      className="pub-box pub-form"
      onSubmit={(event) => void form.handleSubmit((values) => send.run(values))(event)}
    >
      {isClosed && <ClosedNote />}
      <Field {...field('fullName')} autoComplete="name" />
      <Field {...field('email')} type="email" dir="ltr" autoComplete="email" placeholder="name@company.com" />
      <Field {...field('phoneNumber')} type="tel" dir="ltr" autoComplete="tel" placeholder="01" />
      <Field {...field('companyName')} autoComplete="organization" />
      <Select {...field('topic')} className="is-wide" options={CONTACT_TOPICS.map((value) => ({ value, label: t.topics[value] }))} />
      <TextArea {...field('message')} className="is-wide" maxLength={4000} />
      <p className="is-wide text-[15px]">{t.warning}</p>
      {send.error && (
        <p role="alert" className="pub-note is-bad is-wide">
          {send.error}
        </p>
      )}
      <div className="is-wide">
        <button type="submit" disabled={send.busy || isClosed} className={buttonLook()}>
          {send.busy ? sending : t.send}
        </button>
      </div>
    </form>
  );
}
