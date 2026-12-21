import { useQuery } from '@tanstack/react-query';
import { catalog, formatDate, formatMoney, type Unit } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { UnitStatusPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { VisibilityCard } from '../../developer/VisibilityCard';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Field } from '../../ui/Field';
import { Notice } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function UnitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const unit = useQuery({ queryKey: [...DEVELOPER_KEY, 'unit', id], queryFn: () => catalog.unit(id) });
  const details = unit.data && `${unit.data.projectName} · ${t.unitTypes[unit.data.type]} · ${unit.data.areaSqm} ${t.sqm}`;
  return (
    <Screen title={unit.data?.code ?? ''} subtitle={details} onRefresh={unit.refetch} refreshing={unit.isRefetching}>
      <QueryView query={unit}>
        {(data) => (
          <>
            {/* A new version means new values, so the fields start again from them. */}
            <QuickEdit key={data.rowVersion} unit={data} />
            <VisibilityCard key={`v-${data.rowVersion}`} item={data} onSave={(mode, hours) => catalog.setUnitVisibility(id, mode, hours)} />
            <History unitId={id} />
          </>
        )}
      </QueryView>
      <Button variant="glass" label={t.close} onPress={() => router.back()} />
    </Screen>
  );
}

function QuickEdit({ unit }: { unit: Unit }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const [price, setPrice] = useState(String(unit.price));
  const options = { refresh: [DEVELOPER_KEY] };
  const savePrice = useAction(() => catalog.setPrice(unit, Number(price)), options);
  const saveStatus = useAction((status: number) => catalog.setUnitStatus(unit, status), options);
  const error = savePrice.error ?? saveStatus.error;
  return (
    <Card>
      <UnitStatusPill status={unit.status} />
      <Txt look="title">{formatMoney(unit.price, locale)}</Txt>
      {error && <Notice tone="danger">{error}</Notice>}
      {can('units.status.edit') && (
        <Choices
          label={t.status}
          value={unit.status}
          options={Object.entries(t.unitStatus).map(([value, label]) => ({ value: Number(value), label }))}
          onChange={(status) => status !== unit.status && !saveStatus.busy && saveStatus.run(status)}
        />
      )}
      {can('units.price.edit') && (
        <>
          <Field code label={t.price} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
          <Button label={t.savePrice} busy={savePrice.busy} disabled={!(Number(price) > 0) || Number(price) === unit.price} onPress={() => savePrice.run()} />
        </>
      )}
    </Card>
  );
}

function History({ unitId }: { unitId: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const history = useQuery({ queryKey: [...DEVELOPER_KEY, 'history', unitId], queryFn: () => catalog.unitHistory(unitId) });
  return (
    <Card>
      <Txt look="heading">{t.history}</Txt>
      <QueryView query={history}>
        {({ prices, statuses }) =>
          prices.length + statuses.length === 0 ? (
            <Txt color={colors.slate600}>{t.noHistory}</Txt>
          ) : (
            [
              ...prices.map((entry) => ({
                id: `price-${entry.changedAtUtc}-${entry.oldPrice}-${entry.newPrice}-${entry.source}`,
                changedAtUtc: entry.changedAtUtc,
                text: `${formatMoney(entry.oldPrice, locale, true)} › ${formatMoney(entry.newPrice, locale, true)}`,
              })),
              ...statuses.map((entry) => ({
                id: `status-${entry.changedAtUtc}-${entry.oldStatus}-${entry.newStatus}-${entry.source}`,
                changedAtUtc: entry.changedAtUtc,
                text: t.unitStatus[entry.newStatus] ?? '',
              })),
            ]
              .sort((a, b) => b.changedAtUtc.localeCompare(a.changedAtUtc))
              .map((entry) => (
                <Txt key={entry.id} look="small">{entry.text} · {formatDate(entry.changedAtUtc, locale)}</Txt>
              ))
          )
        }
      </QueryView>
    </Card>
  );
}
