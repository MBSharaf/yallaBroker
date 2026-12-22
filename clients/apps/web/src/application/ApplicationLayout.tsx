import { BrandLockup, GlassButton, LocaleToggle, useLocale } from '@yallabroker/ui';
import { LogOut, ShieldCheck } from '@yallabroker/ui/icons';
import { Link, Outlet, useOutletContext } from 'react-router';
import { brand } from '../brand';
import { useSignOut } from '../session/session';
import { applicationCopy } from '@yallabroker/core/copy';

/** Frame for owners whose company is not approved yet: they have no workspace menu. */
export function ApplicationLayout() {
  const { locale } = useLocale();
  const t = applicationCopy[locale];
  const signOut = useSignOut();
  const user = useOutletContext();
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-8 p-4 lg:p-8">
      <header className="yb-glass-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <Link to="/application">
          <BrandLockup {...brand[locale]} />
        </Link>
        <div className="flex items-center gap-2">
          <LocaleToggle />
          <Link
            to="/account/security"
            aria-label={t.security}
            className="grid size-11 place-items-center rounded-btn text-emerald-deep hover:bg-mint-tint/60"
          >
            <ShieldCheck aria-hidden className="size-5" />
          </Link>
          <GlassButton
            variant="ghost"
            size="icon"
            aria-label={t.signOut}
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden className="size-5 rtl:rotate-180" />
          </GlassButton>
        </div>
      </header>
      <main>
        <Outlet context={user} />
      </main>
    </div>
  );
}
