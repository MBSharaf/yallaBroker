import { useQuery } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState, type ReactNode } from 'react';
import { onFields } from '../account/onFields';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { DEVELOPER_KEY, partnersQuery } from './queries';

export function PartnersPage() {
  const { locale } = useLocale();
  const t = catalogCopy[locale].partners;
  const partners = useQuery(partnersQuery);
  const [name, setName] = useState('');
  const results = useQuery({
    queryKey: [...DEVELOPER_KEY, 'brokerages', name],
    queryFn: () => catalog.searchBrokerages(name),
    enabled: name.length > 1,
  });
  const add = useAction(catalog.addPartner, { done: t.added, refresh: [DEVELOPER_KEY] });
  const remove = useAction(catalog.removePartner, { done: t.removed, refresh: [DEVELOPER_KEY] });
  const error = add.error ?? remove.error;
  const isPartner = (id: string) => partners.data?.some((partner) => partner.brokerageId === id) ?? false;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <GlassCard className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-bold">{t.title}</h2>
          <p className="mt-1 text-sm text-ink-soft">{t.text}</p>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        <QueryView query={partners}>
          {(items) =>
            items.length === 0 ? (
              <p className="py-8 text-center text-ink-soft">{t.none}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-ink/10">
                {items.map((partner) => (
                  <Row key={partner.brokerageId} name={partner.name} vip={partner.isPlatformVip}>
                    <GlassButton size="sm" variant="ghost" disabled={remove.busy} aria-label={`${t.remove}: ${partner.name}`} onClick={() => remove.run(partner.brokerageId)}>{t.remove}</GlassButton>
                  </Row>
                ))}
              </ul>
            )
          }
        </QueryView>
      </GlassCard>
      <GlassCard className="flex flex-col gap-4">
        <form className="flex items-end gap-3" onSubmit={onFields<'name'>((fields) => setName(fields.name.trim()))}>
          <TextField name="name" label={t.search} hint={t.searchHint} minLength={2} required className="flex-1" />
          <GlassButton type="submit" variant="glass" className="mb-6">{catalogCopy[locale].searchButton}</GlassButton>
        </form>
        {results.isEnabled && (
          <QueryView query={results}>
            {(items) =>
              items.length === 0 ? (
                <p role="status" className="py-4 text-center text-ink-soft">{t.noResults}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-ink/10">
                  {items.map((company) => (
                    <Row key={company.id} name={company.name} vip={company.isPlatformVip}>
                      <GlassButton size="sm" variant="glass" disabled={add.busy || isPartner(company.id)} aria-label={`${t.add}: ${company.name}`} onClick={() => add.run(company.id)}>{t.add}</GlassButton>
                    </Row>
                  ))}
                </ul>
              )
            }
          </QueryView>
        )}
      </GlassCard>
    </div>
  );
}

function Row({ name, vip, children }: { name: string; vip: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-3.5">
      <span className="min-w-0 text-sm font-semibold wrap-anywhere">{name}</span>
      {vip && <StatusPill tone="gold">VIP</StatusPill>}
      <span className="ms-auto">{children}</span>
    </li>
  );
}
