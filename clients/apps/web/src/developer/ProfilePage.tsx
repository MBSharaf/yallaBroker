import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, type DeveloperProfile } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { textOrNull } from './formValues';
import { MediaSection } from './MediaSection';
import { DEVELOPER_KEY, profileQuery } from './queries';

export function ProfilePage() {
  const profile = useQuery(profileQuery);
  const user = useUser();
  return (
    <QueryView query={profile}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <ProfileForm profile={data} />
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

function ProfileForm({ profile }: { profile: DeveloperProfile }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const canEdit = usePermissions().can('company.profile.edit');
  const save = useAction(catalog.saveProfile, { done: t.saved, refresh: [DEVELOPER_KEY] });
  return (
    <GlassCard className="max-w-3xl">
      <h2 className="text-lg font-bold wrap-anywhere">{profile.companyName}</h2>
      <p className="mt-1 mb-6 text-sm text-ink-soft">{t.profile.text}</p>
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
