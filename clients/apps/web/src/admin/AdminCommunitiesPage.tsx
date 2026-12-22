import { useQuery } from '@tanstack/react-query';
import { adminCommunities, type CommunityDto } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { DataTable, GlassButton, GlassCard, GlassSwitch, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Archive } from '@yallabroker/ui/icons';
import { useRef } from 'react';
import { onFields } from '../account/onFields';
import { ADMIN_COMMUNITIES_KEY, adminCommunitiesListQuery } from '../marketplace/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { adminHomeCopy } from './copy';

export function AdminCommunitiesPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const own = adminHomeCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();
  const communities = useQuery(adminCommunitiesListQuery);
  const refresh = [ADMIN_COMMUNITIES_KEY];
  const save = useAction(({ item, isActive }: { item: CommunityDto; isActive: boolean }) => adminCommunities.update(item.id, { ...item, isActive }), { done: cat.saved, refresh });
  const archive = useAction((id: string) => adminCommunities.archive(id), { done: cat.saved, refresh });
  const error = save.error ?? archive.error;
  const mayCreate = can('platform.communities.create');

  return (
    <div className="s-row">
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={mayCreate ? 's-row s-g53' : 's-row'}>
        <GlassCard className="self-start">
          <h2 className="s-h2 mb-2">{t.adminCommunities.title}</h2>
          <QueryView query={communities}>
            {(items) =>
              items.length === 0 ? (
                <p className="s-sub py-10 text-center">{t.empty.communities}</p>
              ) : (
                <DataTable
                  label={t.adminCommunities.title}
                  rows={items}
                  rowKey={(item) => item.id}
                  columns={[
                    {
                      key: 'name',
                      header: own.community,
                      cell: (item) => (
                        <span className="s-who">
                          <span className="s-thumb"><PropertyPhoto src={item.coverImageUrl} alt="" className="size-full" /></span>
                          <span className="min-w-0 font-medium wrap-anywhere">{locale === 'ar' ? item.nameAr : item.nameEn}</span>
                        </span>
                      ),
                    },
                    { key: 'posts', header: own.postsTitle, cell: (item) => item.postsCount },
                    {
                      key: 'open',
                      header: own.open,
                      cell: (item) =>
                        item.isArchived ? (
                          <StatusPill>{t.adminCommunities.archived}</StatusPill>
                        ) : (
                          <GlassSwitch
                            aria-label={`${own.open}: ${locale === 'ar' ? item.nameAr : item.nameEn}`}
                            checked={item.isActive}
                            disabled={save.busy || !can('platform.communities.edit')}
                            onCheckedChange={(isActive) => save.run({ item, isActive })}
                          />
                        ),
                    },
                    {
                      key: 'archive',
                      header: t.actions.archive,
                      headerHidden: true,
                      cell: (item) =>
                        !item.isArchived && can('platform.communities.delete') ? (
                          <GlassButton size="sm" variant="ghost" disabled={archive.busy} aria-label={`${t.actions.archive}: ${locale === 'ar' ? item.nameAr : item.nameEn}`} onClick={() => archive.run(item.id)}>
                            <Archive aria-hidden className="size-4" />
                          </GlassButton>
                        ) : null,
                    },
                  ]}
                />
              )
            }
          </QueryView>
        </GlassCard>
        {mayCreate && <NewCommunity nextOrder={(communities.data?.length ?? 0) + 1} />}
      </div>
    </div>
  );
}

type Fields = 'slug' | 'nameEn' | 'nameAr' | 'descriptionEn' | 'descriptionAr';

function NewCommunity({ nextOrder }: { nextOrder: number }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale].adminCommunities;
  const own = adminHomeCopy[locale];
  const form = useRef<HTMLFormElement>(null);
  const create = useAction(
    (fields: Record<Fields, string>) =>
      adminCommunities.create({ ...fields, descriptionEn: fields.descriptionEn || null, descriptionAr: fields.descriptionAr || null, displayOrder: nextOrder }),
    { done: catalogCopy[locale].saved, refresh: [ADMIN_COMMUNITIES_KEY], onDone: () => form.current?.reset() },
  );
  return (
    <form ref={form} className="s-card grid content-start gap-3 self-start" onSubmit={onFields<Fields>((fields) => create.run(fields))}>
      <h2 className="s-h2">{own.newCommunity}</h2>
      {create.error && <Notice tone="danger">{create.error}</Notice>}
      <TextField name="nameAr" label={t.nameAr} dir="rtl" required maxLength={120} />
      <TextField name="nameEn" label={t.nameEn} dir="ltr" required maxLength={120} />
      <TextField name="slug" label={t.slug} dir="ltr" required maxLength={80} pattern="[a-zA-Z0-9\-_ ]+" placeholder="new-cairo" />
      <TextField name="descriptionAr" label={t.descAr} dir="rtl" maxLength={500} />
      <TextField name="descriptionEn" label={t.descEn} dir="ltr" maxLength={500} />
      <GlassButton type="submit" disabled={create.busy} className="justify-self-start">{own.newCommunity}</GlassButton>
    </form>
  );
}
