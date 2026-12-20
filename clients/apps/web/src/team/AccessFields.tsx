import { useQuery } from '@tanstack/react-query';
import { SelectField, useLocale } from '@yallabroker/ui';
import { usePermissions } from '../portal/permissions';
import { teamCopy } from '@yallabroker/core/copy';
import { groupsQuery } from './queries';

interface AccessFieldsProps {
  teamId?: string | null;
  dataScope?: number;
  disabled?: boolean;
}

/** Team and data scope, shared by the invitation and the employee profile. */
export function AccessFields({ teamId, dataScope = 1, disabled }: AccessFieldsProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const mine = usePermissions().dataScope;
  const groups = useQuery(groupsQuery).data;

  return (
    <>
      <SelectField
        // The list arrives later, and an uncontrolled select keeps its first value.
        key={groups ? 'ready' : 'loading'}
        name="teamId"
        label={t.team}
        defaultValue={teamId ?? ''}
        disabled={disabled}
        options={[
          { value: '', label: t.noTeam },
          ...(groups ?? []).map((group) => ({ value: group.id, label: group.name })),
        ]}
      />
      <SelectField
        name="dataScope"
        label={t.scope}
        defaultValue={dataScope}
        disabled={disabled}
        // Nobody can give a wider view than their own.
        options={Object.entries(t.scopes)
          .filter(([value]) => Number(value) <= Math.max(mine, dataScope))
          .map(([value, label]) => ({ value, label }))}
      />
    </>
  );
}
