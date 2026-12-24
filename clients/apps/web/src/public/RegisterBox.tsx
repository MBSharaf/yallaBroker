import { useLocale } from '@yallabroker/ui';
import { Lock } from '@yallabroker/ui/icons';
import { ButtonLink, Checks } from './parts';
import { PAGES } from './pages';
import { projectCopy } from './projectCopy';

/** What a visitor gets by registering. Messages, clients and deals need an approved company. */
export function RegisterBox({ next }: { next?: string }) {
  const { locale } = useLocale();
  const t = projectCopy[locale];
  return (
    <div className="pub-box grid gap-3.5 text-start">
      <h2 className="flex items-center gap-2.5 text-[22px]">
        <Lock aria-hidden className="pub-icon" />
        {t.locked}
      </h2>
      <Checks items={t.points} />
      <p>{t.free}</p>
      <ButtonLink to="/apply?role=brokerage">{t.register}</ButtonLink>
      <ButtonLink to={next ? `${PAGES.signIn.path}?next=${encodeURIComponent(next)}` : PAGES.signIn.path} look="plain">
        {t.signIn}
      </ButtonLink>
    </div>
  );
}
