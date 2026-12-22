import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, developerAds, type DeveloperProfile } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { Avatar, GlassButton, Notice, Pairs, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { developerCopy } from './copy';
import { textOrNull } from './formValues';
import { MediaSection } from './MediaSection';
import { assetsQuery, DEVELOPER_KEY, profileQuery, projectsQuery } from './queries';

export function ProfilePage() {
  const profile = useQuery(profileQuery);
  const user = useUser();
  return (
    <QueryView query={profile}>
      {(data) => (
        <div className="s-row">
          <ProfileEditor profile={data} companyId={user.companyId ?? ''} />
          {user.companyId && (
            <MediaSection ownerKind={CatalogAssetOwnerKind.CompanyProfile} ownerId={user.companyId} roles={[CatalogAssetRole.Logo, CatalogAssetRole.Cover]} />
          )}
        </div>
      )}
    </QueryView>
  );
}

/** The form beside the page that brokers see, which follows every letter. */
function ProfileEditor({ profile, companyId }: { profile: DeveloperProfile; companyId: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const own = developerCopy[locale];
  const { can } = usePermissions();
  const canEdit = can('company.profile.edit');
  const [draft, setDraft] = useState({ about: profile.about ?? '', website: profile.website ?? '', phone: profile.phone ?? '', email: profile.email ?? '' });
  const assets = useQuery({ ...assetsQuery(CatalogAssetOwnerKind.CompanyProfile, companyId), enabled: companyId !== '' }).data ?? [];
  const imageOf = (role: number) => assets.find((asset) => asset.role === role)?.signedUrl;
  const projects = useQuery({ ...projectsQuery, enabled: can('projects.view') }).data ?? [];
  const reach = useQuery({ queryKey: ['developer', 'reach'], queryFn: developerAds.reach, enabled: can('projects.view') }).data;
  const save = useAction(
    () => catalog.saveProfile({ about: textOrNull(draft.about), website: textOrNull(draft.website), phone: textOrNull(draft.phone), email: textOrNull(draft.email) }),
    { done: t.saved, refresh: [DEVELOPER_KEY] },
  );
  const field = (name: keyof typeof draft) => ({
    value: draft[name],
    disabled: !canEdit,
    onChange: (event: { target: { value: string } }) => setDraft((current) => ({ ...current, [name]: event.target.value })),
  });

  return (
    <div>
      <div className="s-cover"><PropertyPhoto src={imageOf(CatalogAssetRole.Cover)} alt="" loading="eager" className="size-full" /></div>
      <div className="s-row s-g53 s-over">
        <section className="s-card" aria-label={own.preview}>
          <div className="mb-3 flex items-center gap-3.5">
            {imageOf(CatalogAssetRole.Logo) ? (
              <span className="s-thumb lg"><PropertyPhoto src={imageOf(CatalogAssetRole.Logo)} alt="" loading="eager" className="size-full" /></span>
            ) : (
              <Avatar name={profile.companyName} large />
            )}
            <h2 className="s-h2 text-xl wrap-anywhere"><bdi>{profile.companyName}</bdi></h2>
          </div>
          <p className="mb-4 whitespace-pre-line wrap-anywhere">{draft.about}</p>
          <Pairs
            columns={3}
            items={[
              { label: own.projectsCount, value: projects.length },
              { label: own.units, value: projects.reduce((sum, project) => sum + project.availableCount, 0) },
              { label: own.following, value: reach?.followingCompanies ?? '—' },
            ]}
          />
          {projects.length > 0 && (
            <>
              <h3 className="s-h3 mt-4 mb-2">{own.theirProjects}</h3>
              <div className="s-row s-g3 gap-2!">
                {projects.slice(0, 3).map((project) => (
                  <div key={project.id} className="rounded-panel bg-surface-muted p-2 text-center text-sm">
                    <div className="mb-1.5 h-20 overflow-hidden rounded-xl"><PropertyPhoto src={project.coverImageUrl} alt="" className="size-full" /></div>
                    <bdi className="font-medium">{project.name}</bdi>
                  </div>
                ))}
              </div>
            </>
          )}
          <p className="s-chips s-sub mt-3">
            {[draft.website, draft.phone, draft.email].filter(Boolean).map((line) => <bdi key={line} dir="ltr">{line}</bdi>)}
          </p>
          <p className="s-sub mt-3">{own.preview}</p>
        </section>
        <form
          className="s-card grid content-start gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            save.run(undefined);
          }}
        >
          <h2 className="s-h2">{own.data}</h2>
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <label className="grid gap-1.5 text-sm text-ink-soft">
            {t.profile.about}
            <textarea name="about" rows={4} maxLength={2000} {...field('about')} className="rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink" />
          </label>
          <TextField name="website" label={t.profile.website} type="url" dir="ltr" placeholder="https://" maxLength={300} {...field('website')} />
          <TextField name="phone" label={t.profile.phone} type="tel" dir="ltr" maxLength={50} {...field('phone')} />
          <TextField name="email" label={t.profile.email} type="email" dir="ltr" maxLength={256} {...field('email')} />
          {canEdit && <GlassButton type="submit" disabled={save.busy} className="justify-self-start">{t.save}</GlassButton>}
        </form>
      </div>
    </div>
  );
}
