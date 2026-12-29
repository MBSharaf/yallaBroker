import { POLICY_IDS } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { ArrowUp, WhatsApp } from '@yallabroker/ui/icons';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { PhoneBar, PhoneBarItem } from '../phone/PhoneBar';
import { contactLinks, ContactList } from './contacts';
import { siteCopy } from './copy';
import { PAGES, type SitePage } from './pages';
import { ButtonLink, Headline, plainText } from './parts';
import './site.css';
import './site-motion.css';
import { LookButtons, SiteLogo, SiteMenu } from './SiteMenu';
import { Stage } from './Stage';
import type { StageName } from './stage/views';

const TOP_PAGES = ['home', 'developers', 'brokerages', 'prices', 'faqs', 'about'] as const;
const PHONE_PAGES = ['home', 'developers', 'brokerages', 'prices', 'signIn'] as const;
const FOOTER_GROUPS: { name: 'site' | 'company'; pages: SitePage[] }[] = [
  { name: 'site', pages: ['developers', 'brokerages', 'prices', 'apply'] },
  { name: 'company', pages: ['about', 'faqs', 'contact', 'signIn'] },
];

/** The frame of every page that is open to visitors: top bar, side menu, footer and floating buttons. */
export function SiteFrame({ title, children }: { title: string; children: ReactNode }) {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  return (
    <div className="pub">
      <title>{`${plainText(title)} · ${t.brand}`}</title>
      <div className="pub-page">
        <div className="pub-wash is-mint" />
        <div className="pub-wash is-lavender" />
        <header className="pub-wrap pub-top">
          <SiteLogo />
          <nav aria-label={t.mainMenu}>
            <ul>
              {TOP_PAGES.map((page) => (
                <li key={page}>
                  <NavLink to={PAGES[page].path} end>
                    {t.pages[page]}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <LookButtons />
          <ButtonLink to={PAGES.contact.path} look="plain" small>
            {t.pages.contact}
          </ButtonLink>
          <span className="pub-menu-gap" />
        </header>
        <main>{children}</main>
        <SiteFooter />
      </div>
      <SiteMenu />
      <PhoneBar label={t.shortMenu}>
        {PHONE_PAGES.map((page) => (
          <NavLink key={page} to={PAGES[page].path} end>
            <PhoneBarItem icon={PAGES[page].icon} label={t.shortPages[page]} />
          </NavLink>
        ))}
      </PhoneBar>
      <FloatingButtons />
    </div>
  );
}

function SiteFooter() {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  return (
    <footer className="pub-foot">
      <div className="pub-wrap">
        <div className="pub-foot-grid">
          <div>
            <SiteLogo />
            <p>{t.about}</p>
          </div>
          {FOOTER_GROUPS.map(({ name, pages }) => (
            <div key={name}>
              <h2>{t.groups[name]}</h2>
              <ul>
                {pages.map((page) => (
                  <li key={page}>
                    <Link to={PAGES[page].path}>{t.pages[page]}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h2>{t.groups.talk}</h2>
            <ContactList whatsappName={t.whatsapp} />
          </div>
        </div>
        <ul className="pub-foot-policies">
          {POLICY_IDS.map((id) => (
            <li key={id}>
              <Link to={`/${id}`}>{t.policies[id]}</Link>
            </li>
          ))}
        </ul>
        <div className="pub-foot-end">
          <span>© 2026 {t.brand}</span>
          <span dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            {locale === 'ar' ? 'تنفيذ' : 'Powered by'}{' '}
            <a href="https://pharosline.com" target="_blank" rel="noopener">
              pharosline.com
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}

function scrollToTop() {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
}

function FloatingButtons() {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  const { whatsapp } = contactLinks();
  return (
    <aside aria-label={t.shortcuts} className="pub-float">
      <button type="button" aria-label={t.toTop} className="pub-to-top" onClick={scrollToTop}>
        <svg aria-hidden viewBox="0 0 54 54" className="pub-ring">
          <circle cx="27" cy="27" r="25" />
        </svg>
        <ArrowUp aria-hidden className="pub-icon pub-nudge" />
      </button>
      {whatsapp && (
        <a href={whatsapp.href} target="_blank" rel="noopener" aria-label={`${t.needHelp}. ${t.whatsapp}`} className="pub-whatsapp">
          <i className="pub-pulse" />
          <i className="pub-pulse" />
          <WhatsApp aria-hidden className="pub-icon pub-shake" />
          <span className="pub-bubble">{t.needHelp}</span>
        </a>
      )}
    </aside>
  );
}

interface PageHeadProps {
  title: string;
  tone?: 'mint' | 'lavender' | 'lime';
  lead?: string;
  view: StageName;
  children?: ReactNode;
}

/** The top of an inner page: its name beside the building. On a phone the building comes first. */
export function PageHead({ title, tone, lead, view, children }: PageHeadProps) {
  return (
    <section className="pub-wrap pub-head">
      <div>
        <h1>
          <Headline text={title} tone={tone} />
        </h1>
        {lead && <p className="pub-lead">{lead}</p>}
        {children}
      </div>
      <Stage view={view} />
    </section>
  );
}
