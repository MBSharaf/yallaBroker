import { useQuery } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Notice, StatusPill, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { brokerageSearchQuery, DEVELOPER_KEY, grantsQuery } from './queries';

export function GrantsSection({ targetKind, targetId }: { targetKind: number; targetId: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [search, setSearch] = useState('');
  const enabled = can('visibility.vip_partners.manage');
  const grants = useQuery({
    ...grantsQuery(targetKind, targetId),
    enabled,
  });
  const matches = useQuery({
    ...brokerageSearchQuery(search),
    enabled: enabled && search.length > 1,
  });
  const add = useAction((brokerageId: string) => catalog.addVisibilityGrant(targetKind, targetId, brokerageId), {
    done: t.partners.added,
    refresh: [DEVELOPER_KEY],
  });
  const remove = useAction((id: string) => catalog.removeVisibilityGrant(id), {
    done: t.partners.removed,
    refresh: [DEVELOPER_KEY],
  });
  if (!enabled) return null;

  const grantedIds = new Set(grants.data?.map((grant) => grant.brokerageId));

  return (
    <div className="flex flex-col gap-4 border-t border-hairline pt-5">
      <div>
        <h3 className="text-sm font-semibold">{t.grants.title}</h3>
        <p className="text-xs text-ink-soft">{t.grants.text}</p>
      </div>
      {(add.error || remove.error) && <Notice tone="danger">{add.error ?? remove.error}</Notice>}
      <QueryView query={grants}>
        {(items) =>
          items.length === 0 ? (
            <p className="text-xs text-ink-soft">{t.grants.none}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-ink/10">
              {items.map((grant) => (
                <li key={grant.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="font-semibold">{grant.brokerageName}</span>
                  {grant.isPlatformVip && <StatusPill tone="gold">VIP</StatusPill>}
                  <GlassButton size="sm" variant="ghost" className="ms-auto" disabled={remove.busy} onClick={() => remove.run(grant.id)}>
                    {t.partners.remove}
                  </GlassButton>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      <form className="flex items-end gap-2" onSubmit={onFields<'name'>((fields) => setSearch(fields.name.trim()))}>
        <TextField name="name" label={t.partners.search} minLength={2} required className="flex-1" />
        <GlassButton type="submit" size="sm" variant="glass">{t.searchButton}</GlassButton>
      </form>
      {matches.isEnabled && (
        <QueryView query={matches}>
          {(items) =>
            items.length === 0 ? (
              <p role="status" className="py-3 text-center text-xs text-ink-soft">{t.partners.noResults}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-ink/10 rounded-panel border border-hairline p-2">
                {items.map((company) => (
                  <li key={company.id} className="flex items-center gap-2 py-2 text-sm">
                    <span>{company.name}</span>
                    {company.isPlatformVip && <StatusPill tone="gold">VIP</StatusPill>}
                    <GlassButton
                      size="sm"
                      variant="glass"
                      className="ms-auto"
                      disabled={add.busy || grantedIds.has(company.id)}
                      onClick={() => add.run(company.id)}
                    >
                      {t.partners.add}
                    </GlassButton>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      )}
    </div>
  );
}
