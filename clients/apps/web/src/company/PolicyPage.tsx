import { formatDay } from '@yallabroker/core';
import { POLICIES_UPDATED_ON, policies, type PolicyId, type PolicySection } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { PAGES } from '../public/pages';
import { ButtonLink } from '../public/parts';
import { SiteFrame } from '../public/SiteFrame';
import { companyCopy } from './companyCopy';

export function PolicyPage({ policy }: { policy: PolicyId }) {
  const { locale } = useLocale();
  const t = companyCopy[locale].policy;
  const { title, summary, sections } = policies[policy][locale];
  return (
    <SiteFrame title={title}>
      <div className="pub-wrap pub-section pt-[26px]">
        <div className="pub-text">
          <header>
            <h1>{title}</h1>
            <p className="pub-lead">{summary}</p>
            <p className="mt-3 text-[15px]">
              {t.updated}: <time dateTime={POLICIES_UPDATED_ON}>{formatDay(POLICIES_UPDATED_ON, locale)}</time>
            </p>
          </header>
          {sections.map((section) => (
            <Section key={section.heading} {...section} />
          ))}
          <div className="pub-box is-deep">
            <h2 className="text-[21px]">{t.question}</h2>
            <div className="pub-actions">
              <ButtonLink to={PAGES.contact.path} small>
                {t.contact}
              </ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </SiteFrame>
  );
}

/** A list with an introduction ends with a colon in that introduction, so the text comes first. */
function Section({ heading, text = [], items = [] }: PolicySection) {
  const intro = text[0]?.endsWith(':') ? text.slice(0, 1) : [];
  const rest = text.slice(intro.length);
  const paragraphs = (lines: string[]) => lines.map((line) => <p key={line}>{line}</p>);
  return (
    <section>
      <h2>{heading}</h2>
      {paragraphs(intro)}
      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {paragraphs(rest)}
    </section>
  );
}
