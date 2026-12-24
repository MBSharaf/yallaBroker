import { useQuery } from '@tanstack/react-query';
import { clientControl, type ClientRules } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { RULES_KEY, rulesQuery } from '../control/queries';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';

const within = (value: string, min: number, max: number) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

/** Lets a developer decide how long clients are protected and how fast the team answers. */
export default function ClientRulesScreen() {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const rules = useQuery(rulesQuery);
  const [saved, setSaved] = useState(false);
  return (
    <Screen title={t.rules} subtitle={t.rulesText}>
      <QueryView query={rules}>{(data) => <RulesForm key={`${data.protectionDays}-${data.responseHours}`} rules={data} onSaved={() => setSaved(true)} />}</QueryView>
      {/* Outside the form, which starts again from the saved values. */}
      {saved && <Notice tone="success">{t.rulesSaved}</Notice>}
    </Screen>
  );
}

function RulesForm({ rules, onSaved }: { rules: ClientRules; onSaved: () => void }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const [days, setDays] = useState(String(rules.protectionDays));
  const [hours, setHours] = useState(String(rules.responseHours));
  const save = useAction(() => clientControl.saveRules({ protectionDays: Number(days), responseHours: Number(hours) }), { refresh: [RULES_KEY], onDone: onSaved });
  return (
    <Card style={{ gap: 14 }}>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <Field code label={t.protectionDays} hint={t.protectionHint} value={days} onChangeText={setDays} keyboardType="number-pad" />
      <Field code label={t.responseHours} hint={t.responseHint} value={hours} onChangeText={setHours} keyboardType="number-pad" />
      <Button label={t.save} busy={save.busy} disabled={!within(days, 7, 365) || !within(hours, 1, 24)} onPress={() => save.run()} />
    </Card>
  );
}
