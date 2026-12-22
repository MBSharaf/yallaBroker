import { useLocale } from '@yallabroker/ui';
import { PAGES } from '../public/pages';
import { ButtonLink, TextLink } from '../public/parts';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { audienceCopy } from './audienceCopy';
import { PICTURES } from './pictures';
import { Feature, ReceiptBanner, ScreenWithNote, Steps } from './sections';

export function BrokeragesPage() {
  const { locale } = useLocale();
  const t = audienceCopy[locale].brokerages;
  const pictures = PICTURES[locale];
  return (
    <SiteFrame title={t.title}>
      <PageHead title={t.title} tone="lavender" lead={t.lead} view="close">
        <div className="pub-actions">
          <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
          <TextLink to={PAGES.prices.path}>{t.prices}</TextLink>
        </div>
      </PageHead>
      <ScreenWithNote picture={pictures.unit} alt={t.picture} note={audienceCopy[locale].note} />
      <ReceiptBanner />
      <Feature copy={t.commission} picture={pictures.commissions} />
      <Steps steps={t.steps} />
      <section className="pub-wrap pt-5 pb-[50px]">
        <div className="pub-strip">
          <div>
            <b>{t.free.title}</b>
            <p>{t.free.text}</p>
          </div>
          <ButtonLink to="/apply?role=brokerage" look="dark" small>
            {t.free.start}
          </ButtonLink>
        </div>
      </section>
    </SiteFrame>
  );
}
