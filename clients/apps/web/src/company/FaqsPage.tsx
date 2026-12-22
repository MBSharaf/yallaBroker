import { useLocale } from '@yallabroker/ui';
import { CallBanner } from '../landing/sections';
import { WhatsAppButton } from '../public/contacts';
import { Questions } from '../public/parts';
import { questions } from '../public/questions';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { companyCopy } from './companyCopy';

const GROUPS = ['general', 'developers', 'brokerages', 'prices'] as const;

export function FaqsPage() {
  const { locale } = useLocale();
  const t = companyCopy[locale].faqs;
  return (
    <SiteFrame title={t.title}>
      <PageHead title={t.title} tone="lavender" lead={t.lead} view="roof">
        <div className="pub-actions">
          <WhatsAppButton>{t.chat}</WhatsAppButton>
        </div>
      </PageHead>
      <div className="pub-wrap grid max-w-[900px] gap-11 pt-5 pb-[60px]">
        {GROUPS.map((group) => (
          <section key={group}>
            <h2 className="mb-4 text-[28px]">{t.groups[group]}</h2>
            <Questions items={questions[locale][group]} openFirst={group === 'general'} />
          </section>
        ))}
      </div>
      <CallBanner />
    </SiteFrame>
  );
}
