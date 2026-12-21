import { catalog, VisibilityMode } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { numberOrNull, optionsOf } from './formValues';
import { DEVELOPER_KEY } from './queries';

export function BulkUpdateDialog({
  unitIds, onClose, onDone,
}: { unitIds: string[]; onClose: () => void; onDone: () => void }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const run = useAction(
    (fields: { percentDelta: string; fixedDelta: string; status: string; visibility: string; duration: string }) => {
      const visibilityMode = fields.visibility ? Number(fields.visibility) : null;
      return catalog.bulkUpdateUnits({
        unitIds,
        pricePercentDelta: numberOrNull(fields.percentDelta),
        priceFixedDelta: numberOrNull(fields.fixedDelta),
        status: fields.status ? Number(fields.status) : null,
        visibilityMode,
        durationHours: visibilityMode === VisibilityMode.PlatformVipEarlyAccess ? Number(fields.duration || 24) : null,
      });
    },
    { done: t.bulk.done(unitIds.length), refresh: [DEVELOPER_KEY], onDone },
  );

  return (
    <Modal open size="wide" onClose={onClose} closeLabel={t.close} title={t.bulk.title} description={t.bulk.text}>
      <form
        className="grid gap-5 sm:grid-cols-2"
        onSubmit={onFields<'percentDelta' | 'fixedDelta' | 'status' | 'visibility' | 'duration'>((fields) => run.run(fields))}
      >
        {run.error && <div className="sm:col-span-2"><Notice tone="danger">{run.error}</Notice></div>}
        {can('units.price.edit') && (
          <>
            <TextField name="percentDelta" label={t.bulk.percentDelta} type="number" step="0.5" min={-50} max={200} />
            <TextField name="fixedDelta" label={t.bulk.fixedDelta} type="number" step="1000" />
          </>
        )}
        {can('units.status.edit') && (
          <SelectField
            name="status"
            label={t.status}
            defaultValue=""
            options={[{ value: '', label: t.bulk.keepCurrent }, ...optionsOf(t.unitStatus)]}
          />
        )}
        {can('visibility.manage_mode') && (
          <SelectField
            name="visibility"
            label={t.visibility}
            defaultValue=""
            options={[
              { value: '', label: t.bulk.keepCurrent },
              ...Object.entries(t.visibilityModes).map(([value, item]) => ({ value, label: item.title })),
            ]}
          />
        )}
        <SelectField
          name="duration"
          label={t.duration}
          defaultValue="24"
          options={[{ value: '24', label: t.hours(24) }, { value: '48', label: t.hours(48) }]}
        />
        <GlassButton type="submit" disabled={run.busy} className="sm:col-span-2">{t.bulk.apply}</GlassButton>
      </form>
    </Modal>
  );
}
