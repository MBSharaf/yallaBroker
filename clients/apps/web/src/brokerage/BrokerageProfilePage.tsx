import { useQuery } from '@tanstack/react-query';
import { brokerageApi, type BrokerageProfile } from '@yallabroker/core';
import { brokerageCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { Crown, ShieldCheck } from 'lucide-react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { PINTEREST_ARCHITECTURE } from '../spatial/demoMedia';
import { BROKERAGE_KEY, brokerageProfileQuery } from './queries';

export function BrokerageProfilePage() {
  const profile = useQuery(brokerageProfileQuery);
  return <QueryView query={profile}>{(data) => <BrokerageProfileForm profile={data} />}</QueryView>;
}

function BrokerageProfileForm({ profile }: { profile: BrokerageProfile }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].profile;
  const { can } = usePermissions();
  const editable = can('company.profile.edit');

  const save = useAction(
    (fields: { about: string; website: string; phone: string; email: string; city: string; specialization: string }) =>
      brokerageApi.updateProfile({
        about: fields.about.trim() || null,
        website: fields.website.trim() || null,
        phone: fields.phone.trim() || null,
        email: fields.email.trim() || null,
        city: fields.city.trim() || null,
        specialization: fields.specialization.trim() || null,
      }),
    {
      done: t.savedToast,
      refresh: [BROKERAGE_KEY],
    },
  );

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <GlassCard className="flex flex-col gap-4 overflow-hidden lg:col-span-1">
        <div className="relative h-36 overflow-hidden rounded-panel bg-surface-muted">
          <img
            src={PINTEREST_ARCHITECTURE.interiorSunbeams}
            alt={profile.legalName}
            referrerPolicy="no-referrer"
            className="size-full object-cover"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent"
          />
        </div>
        <h3 className="text-base font-extrabold">{t.verifiedDetails}</h3>
        <div className="flex flex-wrap gap-2">
          {profile.isPlatformVip ? (
            <StatusPill tone="gold">
              <Crown aria-hidden className="size-3.5" />
              {t.vipActive}
            </StatusPill>
          ) : (
            <StatusPill tone="success">
              <ShieldCheck aria-hidden className="size-3.5" />
              {t.vipStandard}
            </StatusPill>
          )}
        </div>
        <dl className="flex flex-col gap-3 text-sm">
          <div>
            <dt className="text-xs text-ink-soft">{t.legalName}</dt>
            <dd className="font-semibold">{profile.legalName}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-soft">{t.country}</dt>
            <dd className="font-semibold">{profile.countryCode}</dd>
          </div>
          {profile.goeicRegistryNo && (
            <div>
              <dt className="text-xs text-ink-soft">{t.goeic}</dt>
              <dd className="font-mono font-semibold" dir="ltr">{profile.goeicRegistryNo}</dd>
            </div>
          )}
        </dl>
        <p className="text-xs text-ink-soft">{t.vipManagedNote}</p>
      </GlassCard>

      <GlassCard className="lg:col-span-2">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={onFields<'about' | 'website' | 'phone' | 'email' | 'city' | 'specialization'>((fields) =>
            save.run(fields),
          )}
        >
          {save.error && (
            <div className="sm:col-span-2">
              <Notice tone="danger">{save.error}</Notice>
            </div>
          )}
          <TextField
            name="about"
            label={t.fields.about}
            defaultValue={profile.about ?? ''}
            disabled={!editable}
            className="sm:col-span-2"
          />
          <TextField
            name="specialization"
            label={t.fields.specialization}
            defaultValue={profile.specialization ?? ''}
            disabled={!editable}
            className="sm:col-span-2"
          />
          <TextField
            name="city"
            label={t.fields.city}
            defaultValue={profile.city ?? ''}
            disabled={!editable}
          />
          <TextField
            name="website"
            label={t.fields.website}
            defaultValue={profile.website ?? ''}
            dir="ltr"
            disabled={!editable}
          />
          <TextField
            name="phone"
            label={t.fields.phone}
            defaultValue={profile.phone ?? ''}
            dir="ltr"
            disabled={!editable}
          />
          <TextField
            name="email"
            label={t.fields.email}
            type="email"
            defaultValue={profile.email ?? ''}
            dir="ltr"
            disabled={!editable}
          />
          {editable && (
            <div className="sm:col-span-2 flex justify-end">
              <GlassButton type="submit" disabled={save.busy}>
                {save.busy ? t.saving : t.save}
              </GlassButton>
            </div>
          )}
        </form>
      </GlassCard>
    </div>
  );
}
