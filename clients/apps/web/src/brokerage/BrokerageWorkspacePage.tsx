import { useQuery } from '@tanstack/react-query';
import { formatCurrency, formatDate } from '@yallabroker/core';
import { brokerageCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { BentoGrid, buttonClass, cn, GlassButton, GlassCard, StatusPill, useLocale } from '@yallabroker/ui';
import { Activity, ArrowUpRight, Bell, Bookmark, Building2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { MarketplaceProjectCardView } from '../marketplace/MarketplaceProjectsTab';
import { QueryView } from '../session/QueryView';
import { brokerageWorkspaceQuery } from './queries';

type WorkspaceTab = 'followed' | 'saved' | 'notifications' | 'activity';

export function BrokerageWorkspacePage() {
  const { locale } = useLocale();
  const t = brokerageCopy[locale];
  const mkt = marketplaceCopy[locale];
  const [tab, setTab] = useState<WorkspaceTab>('followed');
  const workspace = useQuery(brokerageWorkspaceQuery);

  const tabs: { id: WorkspaceTab; label: string; icon: typeof Building2 }[] = [
    { id: 'followed', label: t.workspace.tabs.followed, icon: Building2 },
    { id: 'saved', label: t.workspace.tabs.saved, icon: Bookmark },
    { id: 'notifications', label: t.workspace.tabs.notifications, icon: Bell },
    { id: 'activity', label: t.workspace.tabs.activity, icon: Activity },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label={t.workspace.title} className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <GlassButton
            key={id}
            role="tab"
            aria-selected={tab === id}
            size="sm"
            variant={tab === id ? 'primary' : 'glass'}
            onClick={() => setTab(id)}
          >
            <Icon aria-hidden className="size-3.5" />
            {label}
          </GlassButton>
        ))}
      </div>

      <QueryView query={workspace}>
        {(data) => {
          const savedProjectIds = new Set(data.savedProjects.map((p) => p.id));

          if (tab === 'followed') {
            return data.followedDevelopers.length === 0 ? (
              <GlassCard><p className="py-10 text-center text-ink-soft">{t.overview.empty.followed}</p></GlassCard>
            ) : (
              <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                {data.followedDevelopers.map((dev) => (
                  <GlassCard key={dev.developerId} className="flex flex-col gap-3">
                    <h3 className="text-base font-extrabold">{dev.developerName}</h3>
                    <p className="text-xs text-ink-soft">{formatDate(dev.followedAtUtc, locale)}</p>
                    <Link
                      to={`/portal/marketplace/developers/${dev.developerId}`}
                      className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'mt-auto')}
                    >
                      {mkt.actions.viewDeveloper}
                      <ArrowUpRight aria-hidden className="size-3.5 rtl:-scale-x-100" />
                    </Link>
                  </GlassCard>
                ))}
              </BentoGrid>
            );
          }

          if (tab === 'saved') {
            return (
              <div className="flex flex-col gap-6">
                <section className="flex flex-col gap-3">
                  <h3 className="text-lg font-extrabold">{t.workspace.savedProjectsHeading}</h3>
                  {data.savedProjects.length === 0 ? (
                    <GlassCard><p className="py-8 text-center text-ink-soft">{t.workspace.noSavedProjects}</p></GlassCard>
                  ) : (
                    <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                      {data.savedProjects.map((project) => (
                        <MarketplaceProjectCardView
                          key={project.id}
                          project={project}
                          isSaved={savedProjectIds.has(project.id)}
                        />
                      ))}
                    </BentoGrid>
                  )}
                </section>

                <section className="flex flex-col gap-3">
                  <h3 className="text-lg font-extrabold">{t.workspace.savedUnitsHeading}</h3>
                  {data.savedUnits.length === 0 ? (
                    <GlassCard><p className="py-8 text-center text-ink-soft">{t.workspace.noSavedUnits}</p></GlassCard>
                  ) : (
                    <BentoGrid className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
                      {data.savedUnits.map((unit) => (
                        <GlassCard key={unit.id} className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-bold">{unit.code}</span>
                            <StatusPill tone="success">
                              <bdi>{formatCurrency(unit.price, unit.currencyCode, locale)}</bdi>
                            </StatusPill>
                          </div>
                          <p className="text-sm font-semibold">{unit.projectName}</p>
                          <p className="text-xs text-ink-soft">
                            {unit.developerName} · {mkt.areaSqm(unit.areaSqm)}
                          </p>
                          <Link
                            to={`/portal/marketplace/projects/${unit.projectId}`}
                            className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'mt-2')}
                          >
                            {mkt.actions.viewProject}
                          </Link>
                        </GlassCard>
                      ))}
                    </BentoGrid>
                  )}
                </section>
              </div>
            );
          }

          if (tab === 'notifications') {
            return data.latestNotifications.length === 0 ? (
              <GlassCard><p className="py-10 text-center text-ink-soft">{t.overview.empty.notifications}</p></GlassCard>
            ) : (
              <div className="flex flex-col gap-3">
                {data.latestNotifications.map((item) => (
                  <GlassCard key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className={cn('text-sm wrap-anywhere', !item.isRead && 'font-extrabold')}>
                        {locale === 'ar' ? item.titleAr : item.titleEn}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-soft wrap-anywhere">
                        {locale === 'ar' ? item.bodyAr : item.bodyEn}
                      </p>
                    </div>
                    <Link
                      to={item.deepLink || '/notifications'}
                      className={buttonClass({ variant: 'glass', size: 'sm' })}
                    >
                      {mkt.actions.viewProject}
                    </Link>
                  </GlassCard>
                ))}
              </div>
            );
          }

          return data.myActivity.length === 0 ? (
            <GlassCard><p className="py-10 text-center text-ink-soft">{t.overview.empty.activity}</p></GlassCard>
          ) : (
            <GlassCard>
              <ol className="divide-y divide-hairline">
                {data.myActivity.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="flex items-center gap-2">
                      <StatusPill>{item.activityType}</StatusPill>
                      <span className="wrap-anywhere">{item.summary}</span>
                    </div>
                    <span className="text-xs text-ink-soft">{formatDate(item.occurredAtUtc, locale)}</span>
                  </li>
                ))}
              </ol>
            </GlassCard>
          );
        }}
      </QueryView>
    </div>
  );
}
