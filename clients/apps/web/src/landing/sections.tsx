import { cn, useLocale } from '@yallabroker/ui';
import { Phone } from '@yallabroker/ui/icons';
import type { SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { CompassField } from '../public/CompassField';
import { Field } from '../public/Field';
import { PAGES } from '../public/pages';
import { ButtonLink, buttonLook, Checks, Headline, Receipt, TextLink } from '../public/parts';
import { sectionsCopy } from './sectionsCopy';

export function ReceiptBanner() {
  const { locale } = useLocale();
  const t = sectionsCopy[locale].receiptBanner;
  return (
    <section className="pub-wrap pub-section">
      <div className="pub-banner is-tall">
        <CompassField />
        <div className="pub-cards">
          <Receipt />
        </div>
        <div>
          <h2 className="pub-h2">
            <Headline text={t.title} />
          </h2>
          <p className="pub-lead">{t.text}</p>
          <div className="pub-actions">
            <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
            <TextLink to={PAGES.brokerages.path}>{t.how}</TextLink>
          </div>
        </div>
      </div>
    </section>
  );
}

/** What the short form passes on to the call page. It travels outside the address, so no phone number ends up in a link. */
export interface CallStart {
  fullName: string;
  phoneNumber: string;
}

/** Name and number here, and the rest of the request on the call page. */
export function CallBanner() {
  const { locale } = useLocale();
  const t = sectionsCopy[locale].callBanner;
  const navigate = useNavigate();

  const start = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const state: CallStart = { fullName: String(data.get('fullName')), phoneNumber: String(data.get('phoneNumber')) };
    void navigate(PAGES.call.path, { state });
  };

  return (
    <section className="pub-wrap pt-[30px] pb-10">
      <div className="pub-banner">
        <CompassField />
        <div>
          <h2 className="pub-h2 is-form">
            <Headline text={t.title} tone="lime" />
          </h2>
          <p className="pub-lead">{t.text}</p>
        </div>
        <form className="pub-form is-one" aria-label={t.send} onSubmit={start}>
          <Field label={t.name} name="fullName" placeholder={t.namePlaceholder} autoComplete="name" />
          <Field label={t.phone} name="phoneNumber" type="tel" dir="ltr" placeholder="01" autoComplete="tel" />
          <button type="submit" className={buttonLook('main')}>
            <Phone aria-hidden className="pub-icon" />
            {t.send}
          </button>
        </form>
      </div>
    </section>
  );
}

interface ShotProps {
  picture: { src: string; width: number; height: number };
  alt: string;
  tall?: boolean;
}

function Shot({ picture, alt, tall = false }: ShotProps) {
  return (
    <div className={cn('pub-shot yb-spot', tall && 'is-tall')}>
      <img {...picture} alt={alt} loading="lazy" />
    </div>
  );
}

/** The first screen of a page, with the line that says its names and numbers are made up. */
export function ScreenWithNote({ note, ...shot }: ShotProps & { note: string }) {
  return (
    <section className="pub-wrap py-5">
      <Shot {...shot} />
      <p className="mt-[18px] text-center">
        <span className="pub-tag is-plain">{note}</span>
      </p>
    </section>
  );
}

export interface FeatureCopy {
  title: string;
  text: string;
  checks: string[];
  picture: string;
}

interface FeatureProps {
  copy: FeatureCopy;
  picture: ShotProps['picture'];
  turned?: boolean;
  tall?: boolean;
}

export function Feature({ copy, picture, turned = false, tall }: FeatureProps) {
  return (
    <section className="pub-wrap py-[46px]">
      <div className={cn('pub-duo', turned && 'is-turned')}>
        <div>
          <h2 className="pub-h2 is-feature">
            <Headline text={copy.title} />
          </h2>
          <p className="pub-lead">{copy.text}</p>
          <Checks items={copy.checks} />
        </div>
        <Shot picture={picture} alt={copy.picture} tall={tall} />
      </div>
    </section>
  );
}

export function Steps({ steps }: { steps: { title: string; text: string }[] }) {
  const { locale } = useLocale();
  return (
    <section className="pub-wrap pub-section">
      <h2 className="pub-h2 pub-center">{sectionsCopy[locale].steps}</h2>
      <ol className="pub-row is-3">
        {steps.map(({ title, text }, index) => (
          <li key={title} className="pub-box">
            <span className="pub-badge pub-num">{index + 1}</span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
