import { formatDay } from '@yallabroker/core';
import {
  POLICIES_UPDATED_ON,
  policies,
  POLICY_IDS,
  publicPagesCopy,
  type PolicyId,
  type PolicySection,
} from '@yallabroker/core/copy';
import { cn, GlassCard, useLocale } from '@yallabroker/ui';
import { Link, NavLink } from 'react-router';
import { PublicPage } from './PublicPage';

export function PolicyPage({ policy }: { policy: PolicyId }) {
  const { locale } = useLocale();
  const t = publicPagesCopy[locale];
  const { title, summary, sections } = policies[policy][locale];
  return (
    <PublicPage title={title} lead={summary}>
      <p className="mt-4 text-sm text-ink-soft">
        {t.policy.updated}:{' '}
        <time dateTime={POLICIES_UPDATED_ON}>{formatDay(POLICIES_UPDATED_ON, locale)}</time>
      </p>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav aria-label={t.links.policies} className="max-lg:hidden lg:sticky lg:top-6">
          <ul className="flex flex-col gap-1">
            {POLICY_IDS.map((id) => (
              <li key={id}>
                <NavLink
                  to={`/${id}`}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-btn px-4 py-2.5 text-sm font-semibold text-ink-soft hover:bg-surface hover:text-ink',
                      isActive && 'bg-surface text-ink',
                    )
                  }
                >
                  {t.links.policy[id]}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <GlassCard className="flex flex-col gap-8 sm:p-8">
          {sections.map((section) => (
            <Section key={section.heading} {...section} />
          ))}
          <p className="border-t border-hairline pt-6 text-[15px]">
            {t.policy.question}{' '}
            <Link to="/contact" className="font-semibold text-emerald-deep hover:underline">
              {t.links.contact}
            </Link>
          </p>
        </GlassCard>
      </div>
    </PublicPage>
  );
}

/** A list with an introduction ends with a colon in that introduction, so the text comes first. */
function Section({ heading, text = [], items = [] }: PolicySection) {
  const intro = text[0]?.endsWith(':') ? text.slice(0, 1) : [];
  const rest = text.slice(intro.length);
  const paragraphs = (lines: string[]) =>
    lines.map((line) => (
      <p key={line} className="mt-3">
        {line}
      </p>
    ));
  return (
    <section className="max-w-[70ch] text-[15px] leading-relaxed text-ink-soft">
      <h2 className="text-lg font-bold text-ink">{heading}</h2>
      {paragraphs(intro)}
      {items.length > 0 && (
        <ul className="mt-3 flex list-disc flex-col gap-2 ps-5">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {paragraphs(rest)}
    </section>
  );
}
