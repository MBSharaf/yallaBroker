import { useQuery } from '@tanstack/react-query';
import { clientControl, type ClientRules } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, TextField, useLocale } from '@yallabroker/ui';
import { SlidersHorizontal } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { useAction } from '../session/useAction';
import { RULES_KEY, rulesQuery } from './queries';

/** Lets a developer decide how long clients are protected and how fast the team answers. */
export function ClientRulesButton() {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [open, setOpen] = useState(false);
  const rules = useQuery({ ...rulesQuery, enabled: open }).data;
  const save = useAction((next: ClientRules) => clientControl.saveRules(next), { done: t.rulesSaved, refresh: [RULES_KEY], onDone: () => setOpen(false) });
  return (
    <>
      <GlassButton type="button" variant="glass" onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden className="size-4" />
        {t.rules}
      </GlassButton>
      <Modal open={open} onClose={() => setOpen(false)} closeLabel={t.close} title={t.rules} description={t.rulesText}>
        {rules && (
          <form
            className="flex flex-col gap-5"
            onSubmit={onFields<'days' | 'hours'>(({ days, hours }) => save.run({ protectionDays: Number(days), responseHours: Number(hours) }))}
          >
            {save.error && <Notice tone="danger">{save.error}</Notice>}
            <TextField name="days" type="number" min={7} max={365} required label={t.protectionDays} hint={t.protectionHint} defaultValue={rules.protectionDays} />
            <TextField name="hours" type="number" min={1} max={336} required label={t.responseHours} hint={t.responseHint} defaultValue={rules.responseHours} />
            <GlassButton type="submit" disabled={save.busy}>{t.save}</GlassButton>
          </form>
        )}
      </Modal>
    </>
  );
}
