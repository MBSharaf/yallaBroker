import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, type DeveloperProfile } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { PropertyPhoto } from '../spatial/PropertyPhoto';
import { textOrNull } from './formValues';
import { MediaSection } from './MediaSection';
import { assetsQuery, DEVELOPER_KEY, profileQuery } from './queries';

export function ProfilePage() {
  const profile = useQuery(profileQuery);
  const user = useUser();
  return (
    <QueryView query={profile}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <ProfileForm profile={data} companyId={user.companyId ?? ''} />
          {user.companyId && (
            <MediaSection
              ownerKind={CatalogAssetOwnerKind.CompanyProfile}
              ownerId={user.companyId}
              roles={[CatalogAssetRole.Logo, CatalogAssetRole.Cover]}
            />
          )}
        </div>
      )}
    </QueryView>
  );
}

function ProfileForm({ profile, companyId }: { profile: DeveloperProfile; companyId: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const assets = useQuery({ ...assetsQuery(CatalogAssetOwnerKind.CompanyProfile, companyId), enabled: companyId !== '' });
  const imageOf = (role: number) => assets.data?.find((asset) => asset.role === role)?.signedUrl;
  const canEdit = usePermissions().can('company.profile.edit');
  const save = useAction(catalog.saveProfile, { done: t.saved, refresh: [DEVELOPER_KEY] });
  return (
    <GlassCard className="max-w-3xl overflow-hidden">
      <div className="relative mb-6 h-44 overflow-hidden rounded-panel bg-surface-muted sm:h-52">
        <PropertyPhoto src={imageOf(CatalogAssetRole.Cover)} alt={profile.companyName} loading="eager" className="size-full" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent"
        />
        <div className="absolute bottom-3 start-4 flex items-center gap-3">
          <PropertyPhoto
            src={imageOf(CatalogAssetRole.Logo)}
            alt={profile.companyName}
            loading="eager"
            className="size-14 rounded-2xl border-2 border-white shadow-md"
          />
          <div className="text-white drop-shadow-sm">
            <h2 className="text-lg font-extrabold wrap-anywhere">{profile.companyName}</h2>
            <p className="text-xs text-white/90">{profile.website ?? profile.email ?? ''}</p>
          </div>
        </div>
      </div>
      <p className="mb-6 text-sm text-ink-soft">{t.profile.text}</p>
      <form
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={onFields<'about' | 'website' | 'phone' | 'email'>((fields) =>
          save.run({ about: textOrNull(fields.about), website: textOrNull(fields.website), phone: textOrNull(fields.phone), email: textOrNull(fields.email) }),
        )}
      >
        {save.error && <div className="sm:col-span-2"><Notice tone="danger">{save.error}</Notice></div>}
        <TextField name="about" label={t.profile.about} defaultValue={profile.about ?? ''} maxLength={2000} disabled={!canEdit} className="sm:col-span-2" />
        <TextField name="website" label={t.profile.website} type="url" dir="ltr" placeholder="https://" defaultValue={profile.website ?? ''} maxLength={300} disabled={!canEdit} />
        <TextField name="phone" label={t.profile.phone} type="tel" dir="ltr" defaultValue={profile.phone ?? ''} maxLength={50} disabled={!canEdit} />
        <TextField name="email" label={t.profile.email} type="email" dir="ltr" defaultValue={profile.email ?? ''} maxLength={256} disabled={!canEdit} />
        {canEdit && <GlassButton type="submit" disabled={save.busy} className="sm:col-span-2">{t.save}</GlassButton>}
      </form>
    </GlassCard>
  );
}
