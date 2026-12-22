import { POLICY_IDS, publicPagesCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';
import { brand } from '../brand';

const linkClass = 'inline-block py-1.5 hover:text-ink hover:underline';

/** Links to the company pages and policies, at the end of every page that is open to visitors. */
export function SiteFooter() {
  const { locale } = useLocale();
  const t = publicPagesCopy[locale].links;
  return (
    <footer className="mt-16 border-t border-hairline pt-6 text-sm text-ink-soft">
      <nav aria-label={t.label}>
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          <li>
            <Link to="/about" className={linkClass}>
              {t.about}
            </Link>
          </li>
          <li>
            <Link to="/contact" className={linkClass}>
              {t.contact}
            </Link>
          </li>
          {POLICY_IDS.map((id) => (
            <li key={id}>
              <Link to={`/${id}`} className={linkClass}>
                {t.policy[id]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="mt-4 text-xs">
        {brand[locale].name} · {brand[locale].tagline}
      </p>
    </footer>
  );
}
