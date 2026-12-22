import { useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { CallButton, ContactList, WhatsAppButton } from '../public/contacts';
import { siteCopy } from '../public/copy';
import { SentView } from '../public/SentView';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { companyCopy } from './companyCopy';
import { ContactForm } from './ContactForm';

export function ContactPage() {
  const { locale } = useLocale();
  const t = companyCopy[locale].contact;
  const [reference, setReference] = useState<string>();

  return (
    <SiteFrame title={t.title}>
      {reference ? (
        <SentView reference={reference} />
      ) : (
        <>
          <PageHead title={t.title} lead={t.lead} view="entrance">
            <div className="pub-actions">
              <WhatsAppButton>{siteCopy[locale].openWhatsapp}</WhatsAppButton>
              <CallButton />
            </div>
          </PageHead>
          <section className="pub-wrap pub-section pt-5">
            <div className="pub-duo is-form">
              <ContactForm onSent={setReference} />
              <div className="pub-box is-deep">
                <h2 className="mb-5 text-2xl">{t.details}</h2>
                <ContactList />
              </div>
            </div>
          </section>
        </>
      )}
    </SiteFrame>
  );
}
