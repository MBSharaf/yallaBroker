import { useLocale } from '@yallabroker/ui';
import { ButtonLink } from './parts';
import { projectCopy } from './projectCopy';
import { PageHead, SiteFrame } from './SiteFrame';

export function PriceBox({ label, amount }: { label: string; amount: number }) {
  const { locale } = useLocale();
  return (
    <div className="pub-box is-deep text-start">
      <p>{label}</p>
      <p className="pub-num text-[44px] leading-tight font-bold text-ink">
        {locale === 'en' && <small className="text-[17px]">EGP </small>}
        {new Intl.NumberFormat('en-US').format(amount)}
        {locale === 'ar' && <small className="text-[17px]"> جنيه</small>}
      </p>
    </div>
  );
}

export function MissingPage({ title }: { title: string }) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  return (
    <SiteFrame title={title}>
      <PageHead title={title} tone="lavender" lead={t.missing} view="close">
        <div className="pub-actions">
          <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
        </div>
      </PageHead>
    </SiteFrame>
  );
}
