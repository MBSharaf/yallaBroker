import { publicPagesCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';

const linkClass = 'pub-link is-inline';

/** New tabs, so that reading a policy does not lose the form. */
export function ApplicationConsent() {
  const { locale } = useLocale();
  const { consent: t, links } = publicPagesCopy[locale];
  return (
    <p className="text-[15px]">
      {t.before}{' '}
      <Link to="/terms" target="_blank" className={linkClass}>
        {links.policy.terms}
      </Link>{' '}
      {t.and}{' '}
      <Link to="/privacy" target="_blank" className={linkClass}>
        {links.privacyPolicy}
      </Link>
      {t.after}
    </p>
  );
}
