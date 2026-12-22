import { useLocale } from '@yallabroker/ui';
import { Phone } from '@yallabroker/ui/icons';
import { PAGES } from '../public/pages';
import { ButtonLink, TextLink } from '../public/parts';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { audienceCopy } from './audienceCopy';
import { PICTURES } from './pictures';
import { CallBanner, Feature, ScreenWithNote, Steps } from './sections';

export function DevelopersPage() {
  const { locale } = useLocale();
  const t = audienceCopy[locale].developers;
  const pictures = PICTURES[locale];
  return (
    <SiteFrame title={t.title}>
      <PageHead title={t.title} lead={t.lead} view="above">
        <div className="pub-actions">
          <ButtonLink to={PAGES.call.path} icon={Phone}>
            {t.call}
          </ButtonLink>
          <TextLink to={PAGES.prices.path}>{t.prices}</TextLink>
        </div>
      </PageHead>
      <ScreenWithNote picture={pictures.developerHome} alt={t.picture} note={audienceCopy[locale].note} />
      <Feature copy={t.features.import} picture={pictures.priceImport} turned />
      <Feature copy={t.features.assistant} picture={pictures.assistantChat} tall />
      <Feature copy={t.features.clients} picture={pictures.clients} turned />
      <Steps steps={t.steps} />
      <CallBanner />
    </SiteFrame>
  );
}
