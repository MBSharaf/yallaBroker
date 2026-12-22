import { useQuery } from '@tanstack/react-query';
import { ApiError, catalog, CompanyStatus, CompanyType, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { BrandLockup, buttonClass, GlassCard, LocaleToggle, useLocale } from '@yallabroker/ui';
import { Link, Navigate, useParams } from 'react-router';
import { brand } from '../brand';
import { SiteFooter } from '../company/SiteFooter';
import { QueryView } from '../session/QueryView';
import { currentUserQuery } from '../session/session';

/** Where the WhatsApp link leads: redirects signed-in brokerages directly to Marketplace, or shows safe public teaser. */
export function ProjectTeaserPage() {
  const { projectId = '' } = useParams();
  const { locale } = useLocale();
  const t = catalogCopy[locale].publicPage;
  const names = catalogCopy[locale];
  const session = useQuery({ ...currentUserQuery, retry: false });
  const project = useQuery({ queryKey: ['public-project', projectId], queryFn: () => catalog.publicProject(projectId), retry: false });
  const missing = project.error instanceof ApiError && project.error.status === 404;

  // Signed-in approved brokerage clicking a WhatsApp Deep Link goes straight into the full Marketplace project view!
  if (session.data?.companyType === CompanyType.Brokerage && session.data.companyStatus === CompanyStatus.Approved) {
    return <Navigate to={`/portal/marketplace/projects/${projectId}`} replace />;
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-8 p-5 sm:p-8">
      <title>{`${project.data?.name ?? names.projects} · ${brand[locale].name}`}</title>
      <header className="flex items-center justify-between gap-4">
        <Link to="/"><BrandLockup name={brand[locale].name} /></Link>
        <LocaleToggle />
      </header>
      <main>
        <GlassCard className="flex flex-col gap-5">
          {missing ? (
            <>
              <h1 className="text-2xl font-extrabold">{t.missingTitle}</h1>
              <p className="text-ink-soft">{t.missing}</p>
            </>
          ) : (
            <QueryView query={project}>
              {(data) => (
                <>
                  <div>
                    <p className="text-sm font-semibold text-emerald-deep">{names.projectTypes[data.type]}</p>
                    <h1 className="mt-1 text-3xl font-extrabold wrap-anywhere">{data.name}</h1>
                    <p className="mt-1 text-ink-soft">{t.by} {data.developerName} · {data.district} · {data.city}</p>
                  </div>
                  {data.fromPrice !== null && <p className="text-lg">{t.from} <strong>{formatMoney(data.fromPrice, locale)}</strong></p>}
                  <p className="text-ink-soft">{t.join}</p>
                </>
              )}
            </QueryView>
          )}
          <div className="flex flex-wrap gap-3">
            <Link to="/apply?role=brokerage" className={buttonClass()}>{t.register}</Link>
            <Link to="/sign-in" className={buttonClass({ variant: 'glass' })}>{t.signIn}</Link>
          </div>
        </GlassCard>
      </main>
      <SiteFooter />
    </div>
  );
}
