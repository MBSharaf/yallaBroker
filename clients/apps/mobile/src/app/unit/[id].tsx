import { useQuery } from '@tanstack/react-query';
import { catalog, CatalogAssetOwnerKind, formatDate, formatMoney, type Unit } from '@yallabroker/core';
import { catalogCopy, marketCopy, unitExtraFacts } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { AskPriceApproval } from '../../control/AskPriceApproval';
import { PhotosCard } from '../../developer/PhotosCard';
import { UnitStatusPill } from '../../developer/pills';
import { DEVELOPER_KEY } from '../../developer/queries';
import { VisibilityCard } from '../../developer/VisibilityCard';
import { useOwnUnitPhotos } from '../../photos/useUnitPhotos';
import { useLocale, useTr } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Choices } from '../../ui/Choices';
import { Facts } from '../../ui/Facts';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { BigFigure, OnPhoto } from '../../ui/Scene';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

const NEEDS_APPROVAL = 'PRICE_NEEDS_APPROVAL';

export default function UnitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const tr = useTr();
  const t = catalogCopy[locale];
  const unit = useQuery({ queryKey: [...DEVELOPER_KEY, 'unit', id], queryFn: () => catalog.unit(id) });
  const { photos, ofProject } = useOwnUnitPhotos(id, unit.data);
  const details = unit.data && `${unit.data.projectName} · ${t.unitTypes[unit.data.type]} · ${unit.data.areaSqm} ${t.sqm}`;
  return (
    <Screen scene={photos[0] ?? null} title={unit.data?.code ?? ''} subtitle={details} onRefresh={unit.refetch} refreshing={unit.isRefetching}>
      <QueryView query={unit} shape="photo">
        {(data) => (
          <>
            <OnPhoto>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <UnitStatusPill status={data.status} />
                {ofProject && <Pill label={tr('Photo of the project', 'الصورة للمشروع')} />}
              </View>
              <BigFigure label={marketCopy[locale].price} value={formatMoney(data.price, locale)} />
            </OnPhoto>
            {/* A new version means new values, so the fields start again from them. */}
            <QuickEdit key={data.rowVersion} unit={data} />
            <Details unit={data} />
            <PhotosCard ownerKind={CatalogAssetOwnerKind.Unit} ownerId={id} />
            <VisibilityCard key={`v-${data.rowVersion}`} item={data} onSave={(mode, hours) => catalog.setUnitVisibility(id, mode, hours)} />
            <History unitId={id} />
          </>
        )}
      </QueryView>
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
  const share = useAction(() => catalog.whatsApp(unit.projectId, locale, unit.id), { onDone: ({ text }) => void Share.share({ message: text }) });
  // Below the company's limit, a manager has to agree first.
  const mustAsk = savePrice.code === NEEDS_APPROVAL;
  const error = (mustAsk ? undefined : savePrice.error) ?? saveStatus.error ?? share.error;
  return (
    <Card>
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
          {mustAsk && <AskPriceApproval key={price} unitId={unit.id} price={Number(price)} />}
        </>
      )}
      {can('posts.whatsapp_broadcast') && <Button variant="glass" icon={Share2} label={t.whatsApp.button} busy={share.busy} onPress={() => share.run()} />}
    </Card>
  );
}

/** The facts that brokers see, and the way to change them. */
function Details({ unit }: { unit: Unit }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const facts = [
    { label: t.area, value: unit.areaSqm },
    { label: t.bedrooms, value: unit.bedrooms },
    { label: t.bathrooms, value: unit.bathrooms },
    { label: t.floor, value: unit.floor },
    { label: t.downPayment, value: unit.downPayment === null ? null : formatMoney(unit.downPayment, locale) },
    { label: t.unitYears, value: unit.installmentYears },
    { label: t.unitCommission, value: unit.commissionPercent === null || unit.commissionPercent === undefined ? null : `${unit.commissionPercent}%` },
    { label: t.view, value: unit.view },
    { label: t.finishing, value: unit.finishing },
  ].flatMap(({ label, value }) => (value === null || value === undefined || value === '' ? [] : [{ label, value }]));
  return (
    <Card>
      <Facts items={[...facts, ...unitExtraFacts(unit.extras, locale)]} />
      {unit.description && <Txt look="small">{unit.description}</Txt>}
      {can('units.edit') && <Button small variant="glass" label={t.edit} onPress={() => router.push({ pathname: '/unit-form', params: { id: unit.id } })} />}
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
