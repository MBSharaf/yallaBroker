import { cn, RollingNumber, useLocale } from '@yallabroker/ui';
import { Phone, type Icon } from '@yallabroker/ui/icons';
import { useId, type ReactNode } from 'react';
import { siteCopy } from '../public/copy';
import { PAGES } from '../public/pages';
import { ButtonLink, Checks, Headline, Questions, Receipt, TextLink } from '../public/parts';
import { questions } from '../public/questions';
import { SiteFrame } from '../public/SiteFrame';
import { Stage } from '../public/Stage';
import { homeCopy } from './homeCopy';
import { PICTURES } from './pictures';
import { Pricing } from './Pricing';
import { CallBanner, ReceiptBanner } from './sections';

type HomeCopy = (typeof homeCopy)['ar'];

export function LandingPage() {
  const { locale } = useLocale();
  const t = homeCopy[locale];
  const { general, developers, brokerages } = questions[locale];
  const asked = [general[0], developers[0], developers[3], brokerages[1], general[2]].filter((item) => item !== undefined);

  return (
    <SiteFrame title={t.title}>
      <Hero copy={t} />
      <Promises copy={t} />
      <Problem copy={t.problem} />
      <Pillars copy={t.pillars} />
      <Paths copy={t} />
      <PhoneSection copy={t.phone} />
      <ReceiptBanner />
      <section className="pub-wrap pub-section">
        <h2 className="pub-h2 pub-center">
          <Headline text={t.prices.title} tone="lime" />
        </h2>
        <p className="pub-lead pub-center">{t.prices.text}</p>
        <Pricing />
      </section>
      <section className="pub-wrap pub-section">
        <div className="pub-duo is-faq">
          <div>
            <h2 className="pub-h2">
              <Headline text={t.questions.title} tone="lavender" />
            </h2>
            <p className="pub-lead">{t.questions.text}</p>
            <div className="pub-actions">
              <TextLink to={PAGES.faqs.path}>{t.questions.all}</TextLink>
            </div>
          </div>
          <Questions items={asked} openFirst />
        </div>
      </section>
      <CallBanner />
    </SiteFrame>
  );
}

function Hero({ copy }: { copy: HomeCopy }) {
  const { locale } = useLocale();
  return (
    <section className="pub-wrap pub-hero">
      <div>
        <h1>
          <Headline text={copy.title} />
        </h1>
        <p className="pub-lead">{copy.lead}</p>
        <div className="pub-actions">
          <ButtonLink to={PAGES.call.path} icon={Phone}>
            {copy.call}
          </ButtonLink>
          <TextLink to="/apply?role=brokerage">{copy.startFree}</TextLink>
        </div>
      </div>
      <Stage view="front">
        <Receipt />
        <div className="pub-unit-tag pub-floating is-late">
          <span>{copy.unit.state}</span>
          <b className="pub-num"><RollingNumber>{copy.unit.price}</RollingNumber></b>
          <span>{copy.unit.text}</span>
          <span className="pub-tag justify-self-start">{siteCopy[locale].example}</span>
        </div>
      </Stage>
    </section>
  );
}

function Promises({ copy }: { copy: HomeCopy }) {
  return (
    <section className="pub-wrap">
      <div className="pub-promises">
        <ul>
          {copy.promises.map(({ icon: PromiseIcon, text }) => (
            <li key={text} className="yb-ic-host">
              <PromiseIcon aria-hidden className="pub-icon" />
              {text}
            </li>
          ))}
        </ul>
      </div>
      <ul className="pub-facts pub-num">
        {copy.facts.map(([figure, text]) => (
          <li key={text}>
            <b className="pub-ltr"><RollingNumber>{figure}</RollingNumber></b>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Problem({ copy }: { copy: HomeCopy['problem'] }) {
  return (
    <section className="pub-wrap pub-section">
      <div className="pub-problem">
        <div aria-hidden className="pub-pile">
          {copy.messages.map(([group, text]) => (
            <p key={text}>
              <small>{group}</small>
              {text}
            </p>
          ))}
          <span className="pub-num">+1,000</span>
        </div>
        <div>
          <h2 className="pub-h2">
            <Headline text={copy.title} tone="lavender" />
          </h2>
          <div className="pub-count pub-num">
            <s>1,000</s>
            <b><RollingNumber>10</RollingNumber></b>
          </div>
          <p className="pub-lead">{copy.text}</p>
          <Checks items={copy.checks} />
        </div>
      </div>
    </section>
  );
}

const CAPSULES = ['', 'is-lavender', 'is-lime', ''];

function Pillars({ copy }: { copy: HomeCopy['pillars'] }) {
  const colours = useId();
  return (
    <section className="pub-section pub-ribbon">
      <div className="pub-wrap">
        <h2 className="pub-h2 pub-center">
          <Headline text={copy.title} />
        </h2>
        <div>
          <svg aria-hidden viewBox="0 0 1440 380" preserveAspectRatio="none" className="pub-ribbon-line">
            <defs>
              <linearGradient id={colours}>
                <stop offset="0" stopColor="#D5EE62" />
                <stop offset="0.36" stopColor="#65FAC3" />
                <stop offset="0.7" stopColor="#65FAC3" />
                <stop offset="1" stopColor="#8B7BF7" />
              </linearGradient>
            </defs>
            <path d="M-60 330C180 80 420 190 720 190S1230 330 1500 40" fill="none" stroke={`url(#${colours})`} strokeWidth="112" pathLength={1} />
          </svg>
          <ul className="pub-pillars">
            {copy.items.map(({ icon: PillarIcon, title, text }, index) => (
              <li key={title} className="yb-spot yb-ic-host">
                <span className={cn('pub-capsule', CAPSULES[index])}>
                  <PillarIcon aria-hidden className="pub-icon" />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Paths({ copy }: { copy: HomeCopy }) {
  const { title, lead, developer, brokerage, start, more } = copy.paths;
  return (
    <section className="pub-wrap pub-section">
      <h2 className="pub-h2 pub-center">
        <Headline text={title} />
      </h2>
      <p className="pub-lead pub-center">{lead}</p>
      <div className="pub-row is-2">
        <PathCard {...developer}>
          <ButtonLink to={PAGES.call.path}>{copy.call}</ButtonLink>
          <TextLink to={PAGES.developers.path}>{more}</TextLink>
        </PathCard>
        <PathCard {...brokerage} lavender>
          <ButtonLink to="/apply?role=brokerage" look="mint">
            {start}
          </ButtonLink>
          <TextLink to={PAGES.brokerages.path}>{more}</TextLink>
        </PathCard>
      </div>
    </section>
  );
}

interface PathCardProps {
  icon: Icon;
  title: string;
  text: string;
  points: { icon: Icon; title: string; text: string }[];
  lavender?: boolean;
  children: ReactNode;
}

function PathCard({ icon: PathIcon, title, text, points, lavender = false, children }: PathCardProps) {
  return (
    <article className={cn('pub-path', lavender && 'is-lavender')}>
      <div className="pub-path-head">
        <span>
          <PathIcon aria-hidden className="pub-icon" />
        </span>
        <div>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
      </div>
      <ul>
        {points.map((point) => (
          <li key={point.title} className="yb-ic-host">
            <span>
              <point.icon aria-hidden className="pub-icon" />
            </span>
            <b>{point.title}</b>
            <small>{point.text}</small>
          </li>
        ))}
      </ul>
      <div className="pub-actions">{children}</div>
    </article>
  );
}

function PhoneSection({ copy }: { copy: HomeCopy['phone'] }) {
  const { locale } = useLocale();
  return (
    <section className="pub-wrap pub-section">
      <div className="pub-duo is-phone">
        <div>
          <h2 className="pub-h2">
            <Headline text={copy.title} tone="lime" />
          </h2>
          <p className="pub-lead">{copy.text}</p>
          <Checks items={copy.checks} />
          <div className="pub-actions">
            <ButtonLink to={PAGES.apply.path}>{siteCopy[locale].pages.apply}</ButtonLink>
          </div>
        </div>
        <div className="pub-phone">
          <svg aria-hidden viewBox="0 0 560 600" width="560" height="600">
            <path d="M40 600V250a240 240 0 0 1 480 0v350z" fill="var(--soft)" />
            <path d="M140 600V430a170 170 0 0 1 340 0v170z" fill="#65FAC3" />
          </svg>
          <div>
            <img {...PICTURES[locale].phoneChat} alt={copy.picture} loading="lazy" />
          </div>
        </div>
      </div>
    </section>
  );
}
