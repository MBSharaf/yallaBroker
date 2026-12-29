import { burst, useLocale } from '@yallabroker/ui';
import { WhatsAppButton } from './contacts';
import { siteCopy } from './copy';
import { TextLink } from './parts';
import { PageHead } from './SiteFrame';

const celebrate = (element: Element | null) => burst(element, 'confetti');

/** What a visitor sees after a message or a call request reached the platform. */
export function SentView({ reference }: { reference: string }) {
  const { locale } = useLocale();
  const { sent: t, openWhatsapp } = siteCopy[locale];
  return (
    <PageHead title={t.title} lead={t.lead} view="above">
      <p ref={celebrate} role="status" className="mt-4 font-semibold">
        {t.reference} <bdi className="pub-num">{reference}</bdi>
      </p>
      <div className="pub-actions">
        <WhatsAppButton>{openWhatsapp}</WhatsAppButton>
        <TextLink to="/">{t.home}</TextLink>
      </div>
    </PageHead>
  );
}
