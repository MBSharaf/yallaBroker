import { useQuery } from '@tanstack/react-query';
import { brokerageApi, type BrokerageProfile } from '@yallabroker/core';
import { brokerageCopy } from '@yallabroker/core/copy';
import { Avatar, GlassButton, Lines, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { BROKERAGE_KEY, brokerageProfileQuery } from './queries';

const FIELDS = ['about', 'specialization', 'city', 'website', 'phone', 'email'] as const;
type Draft = Record<(typeof FIELDS)[number], string>;

export function BrokerageProfilePage() {
  const profile = useQuery(brokerageProfileQuery);
  return <QueryView query={profile}>{(data) => <Editor profile={data} />}</QueryView>;
}

/** The form beside the page that developers see, which follows every letter. */
function Editor({ profile }: { profile: BrokerageProfile }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].profile;
  const { can } = usePermissions();
  const editable = can('company.profile.edit');
  const [draft, setDraft] = useState(() => Object.fromEntries(FIELDS.map((name) => [name, profile[name] ?? ''])) as Draft);
  const save = useAction(
    () => {
      const text = (name: keyof Draft) => draft[name].trim() || null;
      return brokerageApi.updateProfile({ about: text('about'), website: text('website'), phone: text('phone'), email: text('email'), city: text('city'), specialization: text('specialization') });
    },
    { done: t.savedToast, refresh: [BROKERAGE_KEY] },
  );
  const field = (name: keyof Draft) => ({
    name,
    label: t.fields[name],
    value: draft[name],
    disabled: !editable,
    onChange: (event: { target: { value: string } }) => setDraft((current) => ({ ...current, [name]: event.target.value })),
  });

  return (
    <div className="s-row s-g53">
      <div className="s-stack">
        <section className="s-card s-deep" aria-label={t.title}>
          <div className="mb-3 flex flex-wrap items-center gap-3.5">
            <Avatar name={profile.companyName} large />
            <div className="min-w-0 flex-1">
              <h2 className="s-h2 text-xl wrap-anywhere"><bdi>{profile.companyName}</bdi></h2>
              <p className="s-sub">{draft.city}</p>
            </div>
            <StatusPill tone={profile.isPlatformVip ? 'vip' : 'success'}>{profile.isPlatformVip ? t.vipActive : t.vipStandard}</StatusPill>
          </div>
          <p className="whitespace-pre-line wrap-anywhere">{draft.about}</p>
          {draft.specialization && <p className="mt-2 text-sm wrap-anywhere">{draft.specialization}</p>}
          <p className="s-chips s-sub mt-3">
            {[draft.website, draft.phone, draft.email].filter(Boolean).map((line) => <bdi key={line} dir="ltr" className="wrap-anywhere">{line}</bdi>)}
          </p>
          <p className="s-sub mt-3">{t.subtitle}</p>
        </section>
        <section className="s-card">
          <h2 className="s-h2 mb-3">{t.verifiedDetails}</h2>
          <Lines
            ruled
            items={[
              { label: t.legalName, value: <bdi>{profile.legalName}</bdi> },
              { label: t.country, value: new Intl.DisplayNames([locale], { type: 'region' }).of(profile.countryCode) ?? profile.countryCode },
              ...(profile.goeicRegistryNo ? [{ label: t.goeic, value: <bdi dir="ltr">{profile.goeicRegistryNo}</bdi> }] : []),
            ]}
          />
          <p className="s-note mt-4">{t.vipManagedNote}</p>
        </section>
      </div>
      <form
        className="s-card grid content-start gap-4 self-start"
        onSubmit={(event) => {
          event.preventDefault();
          save.run();
        }}
      >
        <h2 className="s-h2">{t.title}</h2>
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        <label className="grid gap-1.5 text-sm text-ink-soft">
          {t.fields.about}
          <textarea rows={4} maxLength={2000} name="about" value={draft.about} disabled={!editable} onChange={field('about').onChange} className="rounded-panel border border-hairline bg-surface px-3.5 py-2.5 text-sm text-ink" />
        </label>
        <TextField {...field('specialization')} />
        <TextField {...field('city')} />
        <TextField {...field('website')} type="url" dir="ltr" placeholder="https://" />
        <TextField {...field('phone')} type="tel" dir="ltr" />
        <TextField {...field('email')} type="email" dir="ltr" />
        {editable && <GlassButton type="submit" disabled={save.busy} className="justify-self-start">{save.busy ? t.saving : t.save}</GlassButton>}
      </form>
    </div>
  );
}
