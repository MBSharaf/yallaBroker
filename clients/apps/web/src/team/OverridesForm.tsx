import { useQuery } from '@tanstack/react-query';
import { team, type MemberDetail, type PermissionOverride } from '@yallabroker/core';
import { GlassButton, Notice, SelectField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useAction } from '../session/useAction';
import { teamCopy } from '@yallabroker/core/copy';
import { groupByModule } from './groupByModule';
import { catalogQuery, TEAM_KEY } from './queries';

type Choice = 'role' | 'allow' | 'deny';

/** Exceptions for one person, on top of their roles. */
export function OverridesForm({ member }: { member: MemberDetail }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const catalog = useQuery(catalogQuery);
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(
      member.permissionOverrides.map((item) => [
        item.permissionKey,
        item.isGranted ? 'allow' : 'deny',
      ]),
    ),
  );
  const save = useAction(
    (overrides: PermissionOverride[]) => team.setOverrides(member.membershipId, overrides),
    { done: t.saved, refresh: [TEAM_KEY, ['my-permissions']] },
  );
  const editable = !member.isCompanyOwner || isOwner;

  const submit = () =>
    save.run(
      Object.entries(choices)
        .filter(([, choice]) => choice !== 'role')
        .map(([permissionKey, choice]) => ({ permissionKey, isGranted: choice === 'allow' })),
    );

  return (
    <QueryView query={catalog}>
      {(items) => (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-ink-soft">{t.member.overridesText}</p>
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <div className="flex max-h-[50dvh] flex-col gap-6 overflow-y-auto pe-2">
            {groupByModule(items).map(([module, permissions]) => (
              <section key={module}>
                <h3 className="mb-2 text-sm font-semibold">{t.modules[module] ?? module}</h3>
                <ul className="flex flex-col gap-2">
                  {permissions.map((permission) => {
                    const name =
                      locale === 'ar' ? permission.displayNameAr : permission.displayNameEn;
                    return (
                      <li key={permission.key} className="flex items-center justify-between gap-4">
                        <span className="text-sm">{name}</span>
                        <SelectField
                          label={name}
                          hideLabel
                          className="w-36 shrink-0"
                          // Nobody can allow, or stop blocking, what they do not have.
                          disabled={!editable || !can(permission.key)}
                          value={choices[permission.key] ?? 'role'}
                          onChange={(event) =>
                            setChoices((current) => ({
                              ...current,
                              [permission.key]: event.target.value as Choice,
                            }))
                          }
                          options={[
                            { value: 'role', label: t.member.byRole },
                            { value: 'allow', label: t.member.allow },
                            { value: 'deny', label: t.member.deny },
                          ]}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          {editable && (
            <GlassButton className="self-start" disabled={save.busy} onClick={submit}>
              {t.save}
            </GlassButton>
          )}
        </div>
      )}
    </QueryView>
  );
}
