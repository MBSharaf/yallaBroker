import { useQuery } from '@tanstack/react-query';
import { formatDay, formatMoney, marketplace, resolveUrl, SavedTargetKind, UnitStatus, type MarketplaceProjectDetail, type MarketplaceUnitCard } from '@yallabroker/core';
import { catalogCopy, clientControlCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import FileText from 'lucide-react-native/icons/file-text';
import MessageSquare from 'lucide-react-native/icons/message-square';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { CommissionNote } from '../../../market/CommissionNote';
import { eachOnce, Thumbs } from '../../../market/Gallery';
import { HeartButton } from '../../../market/HeartButton';
import { UpdatedNote } from '../../../market/UpdatedNote';
import { MARKET_KEY, useAskAssistant, useSavedIds } from '../../../market/useMarket';
import { VisibilityPills } from '../../../market/VisibilityPills';
import { isSamePicture } from '../../../photos/useUnitPhotos';
import { useLocale, useTr } from '../../../session/locale';
import { usePermissions } from '../../../session/permissions';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Choices } from '../../../ui/Choices';
import { Facts } from '../../../ui/Facts';
import { Grid } from '../../../ui/Grid';
import { Photo } from '../../../ui/Photo';
import { Notice, Pill } from '../../../ui/Pill';
import { BigFigure, Glass, OnPhoto } from '../../../ui/Scene';
import { QueryView, Screen } from '../../../ui/Screen';
import { colors } from '../../../ui/theme';
import { Txt } from '../../../ui/Txt';

const STEP = 20;

export default function MarketplaceProjectDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const detail = useQuery({ queryKey: [...MARKET_KEY, 'project', id], queryFn: () => marketplace.project(id) });
  const summary = detail.data?.summary;
  const [chosen, setChosen] = useState(0);
  const photos = detail.data ? eachOnce([detail.data.summary.coverImageUrl, ...detail.data.assets.filter((asset) => asset.contentType.startsWith('image/')).map((asset) => asset.url)]) : [];
  return (
    <Screen wide scene={photos[chosen] ?? null} title={summary?.name ?? marketplaceCopy[locale].tabs.projects} subtitle={summary && `${summary.developerName} · ${summary.district}`} onRefresh={detail.refetch} refreshing={detail.isRefetching}>
      <QueryView query={detail} shape="photo">
        {(data) => (
          <>
            <AboutProject data={data} />
            <Thumbs photos={photos} chosen={chosen} onChoose={setChosen} />
            <Grid>
              <Actions data={data} />
            </Grid>
            {data.summary.isSummaryOnly ? <Models data={data} /> : <Units units={data.units} projectPhoto={data.summary.coverImageUrl} />}
          </>
        )}
      </QueryView>
    </Screen>
  );
}

function AboutProject({ data: { summary } }: { data: MarketplaceProjectDetail }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  const savedIds = useSavedIds();
  return (
    <>
      <OnPhoto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingEnd: 56 }}>
          <Pill tone="success" label={cat.projectTypes[summary.type] ?? ''} />
          <VisibilityPills item={summary} />
        </View>
        <BigFigure label={t.from} value={summary.fromPrice === null ? cat.noPrice : formatMoney(summary.fromPrice, locale, true)} />
        <HeartButton kind={SavedTargetKind.Project} id={summary.id} name={summary.name} isSaved={savedIds.has(summary.id)} />
      </OnPhoto>
      <Glass>
        <Facts
          items={[
            { label: t.available, value: summary.availableUnitsCount === null ? t.noNumber : t.found(summary.availableUnitsCount) },
            { label: t.payment, value: t.terms(summary.downPaymentPercent, summary.installmentYears) },
            { label: t.delivery, value: summary.deliveryDate ? formatDay(summary.deliveryDate, locale) : t.noDate },
          ]}
        />
        <UpdatedNote exact at={summary.updatedAtUtc} />
      </Glass>
    </>
  );
}

function Actions({ data: { summary, description, facilities, offers, assets } }: { data: MarketplaceProjectDetail }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const { can } = usePermissions();
  const ask = useAskAssistant({ developerTenantId: summary.developerId, projectId: summary.id });
  const files = assets.filter((asset) => !asset.contentType.startsWith('image/'));
  return (
    <Card>
      {description && <Txt look="small">{description}</Txt>}
      {facilities && <Txt look="small" color={colors.slate600}>{facilities}</Txt>}
      {offers.map((offer) => <Notice key={offer.id} tone="gold">{`${offer.title}${offer.offerPrice === null ? '' : `: ${formatMoney(offer.offerPrice, locale)}`}`}</Notice>)}
      {ask.error && <Notice tone="danger">{ask.error}</Notice>}
      {can('broker_chat.send') && <Button icon={MessageSquare} label={t.ask} busy={ask.busy} onPress={() => ask.run()} />}
      {can('pipeline.leads.create') && <Button variant="warm" label={clientControlCopy[locale].offerRegister} onPress={() => router.push(`/crm/register-lead?developerId=${summary.developerId}&projectId=${summary.id}`)} />}
      <Button variant="glass" label={marketplaceCopy[locale].actions.viewDeveloper} onPress={() => router.push(`/marketplace/developer/${summary.developerId}`)} />
      {files.map((file) => <Button key={file.id} small variant="glass" icon={FileText} label={file.fileName} onPress={() => void Linking.openURL(resolveUrl(file.url))} />)}
    </Card>
  );
}

function Models({ data: { summaryOnlyModels } }: { data: MarketplaceProjectDetail }) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  return (
    <>
      <Txt look="heading">{t.sections.summaryModels}</Txt>
      <Notice tone="neutral">{t.sections.summaryNote}</Notice>
      <Grid>
        {summaryOnlyModels.map((model) => (
          <Card key={`${model.unitType}-${model.bedrooms ?? 'na'}-${model.currencyCode}`}>
            <Pill label={catalogCopy[locale].unitTypes[model.unitType] ?? ''} />
            <Txt bold>{t.fromPrice} {formatMoney(model.fromPrice, locale)}</Txt>
            <Txt look="small" color={colors.slate600}>{[t.areaSqm(model.minAreaSqm), model.bedrooms === null ? '' : t.rooms(model.bedrooms)].filter(Boolean).join(' · ')}</Txt>
          </Card>
        ))}
      </Grid>
    </>
  );
}

/** Compact rows: a small photo, the price and the facts. A row opens the unit. */
function Units({ units, projectPhoto }: { units: MarketplaceUnitCard[]; projectPhoto: string | null }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketplaceCopy[locale];
  const [only, setOnly] = useState<'free' | 'all'>('free');
  const [shown, setShown] = useState(STEP);
  const free = units.filter((unit) => unit.status === UnitStatus.Available);
  const items = only === 'free' ? free : units;
  return (
    <>
      <Txt look="heading">{t.sections.units}</Txt>
      <Choices line label={t.sections.units} value={only} onChange={setOnly} options={[{ value: 'free', label: `${tr('Available', 'المتاح')} (${free.length})` }, { value: 'all', label: `${tr('All', 'الكل')} (${units.length})` }]} />
      {items.length === 0 && <Card><Txt color={colors.slate600}>{t.empty.units}</Txt></Card>}
      <Grid>{items.slice(0, shown).map((unit) => <UnitRow key={unit.id} unit={unit} projectPhoto={projectPhoto} />)}</Grid>
      {shown < items.length && <Button variant="glass" label={marketCopy[locale].more} onPress={() => setShown(shown + STEP)} />}
    </>
  );
}

function UnitRow({ unit, projectPhoto }: { unit: MarketplaceUnitCard; projectPhoto: string | null }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const facts = [cat.unitTypes[unit.unitType], unit.bedrooms === null ? '' : t.rooms(unit.bedrooms), t.areaSqm(unit.areaSqm)].filter(Boolean);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${marketCopy[locale].details}: ${unit.code}`} onPress={() => router.push(`/marketplace/unit/${unit.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ flexDirection: 'row', gap: 12, padding: 10 }}>
        <Photo url={unit.coverImageUrl ?? projectPhoto} label="" style={{ width: 104, aspectRatio: 0.95, borderRadius: 15 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt code look="small" bold>{unit.code}</Txt>
            <Pill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'} label={cat.unitStatus[unit.status] ?? ''} />
          </View>
          <Txt bold>{formatMoney(unit.price, locale)}</Txt>
          <Txt look="small" color={colors.slate600}>{facts.join(' · ')}</Txt>
          <CommissionNote commission={unit.commission} />
          {isSamePicture(unit.coverImageUrl ?? projectPhoto, projectPhoto) && <Txt look="small" color={colors.slate500}>{tr('Photo of the project', 'الصورة للمشروع')}</Txt>}
          <UpdatedNote at={unit.updatedAtUtc} />
        </View>
      </Card>
    </Pressable>
  );
}
