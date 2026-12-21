import { useQuery } from '@tanstack/react-query';
import { adminCommunities } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Modal, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Archive, Plus } from 'lucide-react';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { ADMIN_COMMUNITIES_KEY, adminCommunitiesListQuery } from '../marketplace/queries';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { AdminLaunchBoostPanel } from './AdminLaunchBoostPanel';

export function AdminCommunitiesPage() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const { can } = usePermissions();
  const [creating, setCreating] = useState(false);
  const communities = useQuery(adminCommunitiesListQuery);

  const archive = useAction((id: string) => adminCommunities.archive(id), {
    done: cat.saved,
    refresh: [ADMIN_COMMUNITIES_KEY],
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-extrabold">{t.adminCommunities.title}</h2>
        {can('platform.communities.create') && (
          <GlassButton onClick={() => setCreating(true)}>
            <Plus aria-hidden className="size-4" />
            {t.actions.createCommunity}
          </GlassButton>
        )}
      </div>
      {archive.error && <Notice tone="danger">{archive.error}</Notice>}

      <QueryView query={communities}>
        {(items) =>
          items.length === 0 ? (
            <GlassCard>
              <p className="py-10 text-center text-ink-soft">{t.empty.communities}</p>
            </GlassCard>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => (
                <GlassCard key={item.id} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill tone={item.isArchived ? 'danger' : 'success'}>
                      {item.isArchived ? t.adminCommunities.archived : t.adminCommunities.active}
                    </StatusPill>
                    <span className="text-xs text-ink-soft">{t.adminCommunities.postsCount(item.postsCount)}</span>
                  </div>
                  <div>
                    <h3 className="font-extrabold">{locale === 'ar' ? item.nameAr : item.nameEn}</h3>
                    <p className="text-xs text-ink-soft" dir="ltr">/{item.slug}</p>
                    {(locale === 'ar' ? item.descriptionAr : item.descriptionEn) && (
                      <p className="mt-2 text-sm text-ink-soft">
                        {locale === 'ar' ? item.descriptionAr : item.descriptionEn}
                      </p>
                    )}
                  </div>
                  {!item.isArchived && can('platform.communities.delete') && (
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      className="mt-auto self-end text-danger"
                      disabled={archive.busy}
                      onClick={() => archive.run(item.id)}
                    >
                      <Archive aria-hidden className="size-4" />
                      {t.actions.archive}
                    </GlassButton>
                  )}
                </GlassCard>
              ))}
            </div>
          )
        }
      </QueryView>

      <AdminLaunchBoostPanel />

      {creating && <NewCommunityDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewCommunityDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const create = useAction(
    (fields: { slug: string; nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string; displayOrder: string }) =>
      adminCommunities.create({
        slug: fields.slug,
        nameEn: fields.nameEn,
        nameAr: fields.nameAr,
        descriptionEn: fields.descriptionEn || null,
        descriptionAr: fields.descriptionAr || null,
        displayOrder: Number(fields.displayOrder) || 10,
      }),
    { done: cat.saved, refresh: [ADMIN_COMMUNITIES_KEY], onDone: onClose },
  );

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={cat.close} title={t.actions.createCommunity}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={onFields<'slug' | 'nameEn' | 'nameAr' | 'descriptionEn' | 'descriptionAr' | 'displayOrder'>((fields) =>
          create.run(fields),
        )}
      >
        {create.error && (
          <div className="sm:col-span-2">
            <Notice tone="danger">{create.error}</Notice>
          </div>
        )}
        <TextField name="slug" label={t.adminCommunities.slug} dir="ltr" required />
        <TextField name="displayOrder" label={t.adminCommunities.order} type="number" defaultValue="10" dir="ltr" />
        <TextField name="nameEn" label={t.adminCommunities.nameEn} required />
        <TextField name="nameAr" label={t.adminCommunities.nameAr} required />
        <TextField name="descriptionEn" label={t.adminCommunities.descEn} className="sm:col-span-2" />
        <TextField name="descriptionAr" label={t.adminCommunities.descAr} className="sm:col-span-2" />
        <GlassButton type="submit" disabled={create.busy} className="sm:col-span-2">
          {cat.save}
        </GlassButton>
      </form>
    </Modal>
  );
}
