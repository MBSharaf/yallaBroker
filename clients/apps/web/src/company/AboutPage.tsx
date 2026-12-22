import { publicPagesCopy } from '@yallabroker/core/copy';
import { buttonClass, GlassCard, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { PublicPage } from './PublicPage';

export function AboutPage() {
  const { locale } = useLocale();
  const { about: t, links } = publicPagesCopy[locale];
  return (
    <PublicPage title={t.title} lead={t.lead}>
      <section className="mt-12 max-w-[70ch]">
        <h2 className="text-2xl font-extrabold">{t.problem.heading}</h2>
        {t.problem.text.map((line) => (
          <p key={line} className="mt-3 leading-relaxed text-ink-soft">
            {line}
          </p>
        ))}
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-extrabold">{t.offer.heading}</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {t.offer.items.map(({ title, text }) => (
            <GlassCard key={title}>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{text}</p>
            </GlassCard>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-extrabold">{t.values.heading}</h2>
        <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {t.values.items.map(({ title, text }) => (
            <div key={title} className="border-t border-hairline pt-4">
              <dt className="font-bold">{title}</dt>
              <dd className="mt-1 text-[15px] leading-relaxed text-ink-soft">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-12 flex flex-wrap items-center gap-4">
        <p className="font-semibold">{t.cta}</p>
        <Link to="/contact" className={buttonClass()}>
          {links.contact}
        </Link>
      </div>
    </PublicPage>
  );
}
