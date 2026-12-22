import { useQuery } from '@tanstack/react-query';
import { developerAds, formatDay, SponsoredCampaignStatus, type DeveloperCampaign } from '@yallabroker/core';
import { Bars, buttonClass, DataTable, EmptyState, Funnel, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { Megaphone } from '@yallabroker/ui/icons';
import { Link } from 'react-router';
import { projectsQuery } from '../developer/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { adsCopy } from './copy';
import { useNow } from '../session/useNow';

const DAY = 86_400_000;
const SHOWN_DAYS = 7;

export function AdsPage() {
  const { locale } = useLocale();
  const t = adsCopy[locale];
  const { can } = usePermissions();
  const campaigns = useQuery({ queryKey: ['developer', 'campaigns'], queryFn: developerAds.campaigns });
  const makeAd = can('billing.manage') && <Link to="/portal/ads/new" className={buttonClass()}>{t.make}</Link>;

  return (
    <QueryView query={campaigns}>
      {(items) => {
        const main = items.find((item) => item.status === SponsoredCampaignStatus.Active) ?? items[0];
        if (!main) {
          return <EmptyState title={t.none} text={t.noneText} icon={<Megaphone className="size-7" />}>{makeAd}</EmptyState>;
        }
        return (
          <div className="s-row">
            <CampaignHero campaign={main} canBuy={can('billing.manage')} />
            {main.status === SponsoredCampaignStatus.Paused && <Notice tone="gold">{t.paused}</Notice>}
            <div className="s-row s-g53">
              <section className="s-card">
                <h2 className="s-h2 mb-3">{t.perDay}</h2>
                {main.dailySeries.length === 0 ? (
                  <p className="s-sub py-8 text-center">{t.noViews}</p>
                ) : (
                  <Bars
                    label={t.perDay}
                    items={main.dailySeries.slice(-SHOWN_DAYS).map((day) => ({
                      key: day.dateUtc,
                      label: String(Number(day.dateUtc.slice(8, 10))),
                      value: day.impressions,
                      text: day.impressions.toLocaleString('en-US'),
                    }))}
                  />
                )}
              </section>
              <section className="s-card s-deep flex flex-col items-start gap-3">
                <h2 className="s-h2">{t.haveProject}</h2>
                <p className="s-sub">{t.haveText}</p>
                {makeAd}
              </section>
            </div>
            <section className="s-card">
              <h2 className="s-h2 mb-2">{t.all}</h2>
              <DataTable
                label={t.all}
                rows={items}
                rowKey={(item) => item.id}
                columns={[
                  { key: 'name', header: t.name, cell: (item) => <bdi className="font-medium">{item.projectName ?? '—'}</bdi> },
                  { key: 'when', header: t.when, cell: (item) => `${formatDay(item.startsAtUtc, locale)} - ${formatDay(item.endsAtUtc, locale)}` },
                  { key: 'views', header: t.views, cell: (item) => item.totalImpressions.toLocaleString('en-US') },
                  { key: 'clicks', header: t.clicks, cell: (item) => item.totalClicks.toLocaleString('en-US') },
                  { key: 'status', header: t.status, cell: (item) => <CampaignStatus campaign={item} /> },
                ]}
              />
            </section>
          </div>
        );
      }}
    </QueryView>
  );
}

function CampaignStatus({ campaign }: { campaign: DeveloperCampaign }) {
  const { locale } = useLocale();
  const t = adsCopy[locale];
  const now = useNow();
  const days = Math.max(1, Math.ceil((Date.parse(campaign.endsAtUtc) - now) / DAY));
  const active = campaign.status === SponsoredCampaignStatus.Active;
  return <StatusPill tone={active ? 'success' : campaign.status === SponsoredCampaignStatus.Paused ? 'gold' : 'neutral'}>{active ? t.left(days) : t.statuses[campaign.status]}</StatusPill>;
}

function CampaignHero({ campaign, canBuy }: { campaign: DeveloperCampaign; canBuy: boolean }) {
  const { locale } = useLocale();
  const t = adsCopy[locale];
  const project = useQuery(projectsQuery).data?.find((item) => item.id === campaign.projectId);
  const share = campaign.totalImpressions > 0 ? Math.round((campaign.totalClicks / campaign.totalImpressions) * 100) : 0;
  return (
    <section className="s-hero slim">
      <div className="s-hero-text">
        <CampaignStatus campaign={campaign} />
        <div>
          <h2 className="s-title"><bdi>{campaign.projectName ?? project?.name}</bdi></h2>
          <p className="s-sub mt-1">
            {t.ends(formatDay(campaign.endsAtUtc, locale))}
            {campaign.includedPushes > 0 && `. ${t.pushes(campaign.includedPushes)}`}
          </p>
        </div>
        <div className="s-chips mt-auto pt-1">
          {canBuy && <Link to={`/portal/ads/new?project=${campaign.projectId}`} className={buttonClass()}>{t.extend}</Link>}
          <Link to={`/portal/projects/${campaign.projectId}`} className={buttonClass({ variant: 'glass' })}>{t.project}</Link>
        </div>
      </div>
      <div className="s-card">
        <h2 className="s-h2 mb-4">{t.reach}</h2>
        <Funnel items={[{ label: t.seen, value: campaign.totalImpressions }, { label: t.opened, value: campaign.totalClicks }]} />
        <p className="s-note mt-4">{share}% {t.share}</p>
      </div>
      <figure className="s-shot m-0">
        <PropertyPhoto src={project?.coverImageUrl} alt={project?.name ?? ''} loading="eager" className="absolute inset-0 size-full" />
      </figure>
    </section>
  );
}
