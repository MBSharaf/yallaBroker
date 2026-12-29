import { POLICY_IDS } from '@yallabroker/core/copy';
import { BrandMark, useLocale, useTheme } from '@yallabroker/ui';
import { Menu, Moon, Sun, X } from '@yallabroker/ui/icons';
import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { CallButton, WhatsAppButton } from './contacts';
import { siteCopy } from './copy';
import { PAGES, type SitePage } from './pages';

export function SiteLogo() {
  const { locale } = useLocale();
  return (
    <Link to="/" className="pub-logo">
      <BrandMark />
      <span>{siteCopy[locale].brand}</span>
    </Link>
  );
}

export function LookButtons() {
  const { locale, setLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const { otherLanguage, theme: themeLabel } = siteCopy[locale];
  const other = locale === 'ar' ? 'en' : 'ar';
  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <>
      <button type="button" lang={other} aria-label={otherLanguage.label} className="pub-round" onClick={() => setLocale(other)}>
        {otherLanguage.short}
      </button>
      <button type="button" aria-label={themeLabel} className="pub-round yb-ic-swap" onClick={toggleTheme}>
        <Icon aria-hidden className="pub-icon" />
      </button>
    </>
  );
}

const GROUPS: { name: 'site' | 'company' | 'start'; pages: SitePage[] }[] = [
  { name: 'site', pages: ['home', 'developers', 'brokerages', 'prices', 'example'] },
  { name: 'company', pages: ['about', 'faqs', 'contact'] },
  { name: 'start', pages: ['apply', 'call', 'signIn'] },
];

/** The panel with every page of the site. Escape and any link in it close it. */
export function SiteMenu() {
  const { locale } = useLocale();
  const t = siteCopy[locale];
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLElement>(null);
  const Icon = open ? X : Menu;

  return (
    <details
      className="pub-menu"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <summary ref={button} aria-label={t.menu} className="yb-ic-swap">
        <Icon aria-hidden className="pub-icon" />
      </summary>
      <div
        className="pub-panel"
        onClick={(event) => {
          if ((event.target as Element).closest('a')) setOpen(false);
        }}
      >
        <div className="pub-panel-head">
          <SiteLogo />
          <LookButtons />
        </div>
        {GROUPS.map(({ name, pages }) => (
          <div key={name}>
            <h3>{t.groups[name]}</h3>
            <nav aria-label={t.groups[name]}>
              {pages.map((page) => {
                const { path, icon: PageIcon } = PAGES[page];
                return (
                  <NavLink key={page} to={path} end>
                    <PageIcon aria-hidden className="pub-icon" />
                    {t.pages[page]}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}
        <div>
          <h3>{t.groups.policies}</h3>
          <nav aria-label={t.groups.policies} className="is-small">
            {POLICY_IDS.map((id) => (
              <NavLink key={id} to={`/${id}`}>
                {t.policies[id]}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="pub-panel-calls">
          <CallButton look="main" small>
            {t.phone}
          </CallButton>
          <WhatsAppButton small>{t.whatsapp}</WhatsAppButton>
        </div>
      </div>
    </details>
  );
}
