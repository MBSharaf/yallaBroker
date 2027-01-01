import { useQuery } from '@tanstack/react-query';
import { formatDay, formatMoney, marketplace, SavedTargetKind, UnitStatus, type MarketplaceUnitCard } from '@yallabroker/core';
import { catalogCopy, clientControlCopy, marketCopy, marketplaceCopy, unitExtraFacts } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Clock from 'lucide-react-native/icons/clock';
import Handshake from 'lucide-react-native/icons/handshake';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Share2 from 'lucide-react-native/icons/share-2';
import UserPlus from 'lucide-react-native/icons/user-plus';
import { useState } from 'react';
import { View } from 'react-native';
import { HoldRequestSheet } from '../../../control/HoldRequestSheet';
import { OfferClientSheet } from '../../../control/OfferClientSheet';
import { Calculator } from '../../../market/Calculator';
import { CommissionNote } from '../../../market/CommissionNote';
import { Thumbs } from '../../../market/Gallery';
import { HeartButton } from '../../../market/HeartButton';
import { MasterPlanCard, UnitDrawingCard } from '../../../market/UnitDrawing';
import { UpdatedNote } from '../../../market/UpdatedNote';
import { MARKET_KEY, useAskAssistant, useSavedIds, useShareUnit } from '../../../market/useMarket';
import { VisibilityPills } from '../../../market/VisibilityPills';
import { useMarketUnitPhotos } from '../../../photos/useUnitPhotos';
import { useLocale, useTr } from '../../../session/locale';
import { usePermissions } from '../../../session/permissions';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Facts } from '../../../ui/Facts';
import { Notice, Pill } from '../../../ui/Pill';
import { BigFigure, Glass, OnPhoto } from '../../../ui/Scene';
import { QueryView, Screen } from '../../../ui/Screen';
import { Txt } from '../../../ui/Txt';

/** Everything a broker needs about one unit: photos, price, terms, commission, and what to do next. */
export default function MarketplaceUnitScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const tr = useTr();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  const mkt = marketplaceCopy[locale];
  const comma = locale === 'ar' ? '، ' : ', ';
  const detail = useQuery({ queryKey: [...MARKET_KEY, 'unit', id], queryFn: () => marketplace.unit(id), staleTime: 0 });
  const savedIds = useSavedIds();
  const summary = detail.data?.summary;
  const [chosen, setChosen] = useState(0);
  const { photos, ofProject } = useMarketUnitPhotos(detail.data);
  return (
    <Screen
      title={summary ? `${cat.unitTypes[summary.unitType] ?? cat.unit}${comma}${summary.projectName}` : cat.unit}
      subtitle={summary && [summary.district, summary.city].join(comma)}
      scene={photos[chosen] ?? null}
      onRefresh={detail.refetch}
      refreshing={detail.isRefetching}
    >
      <QueryView query={detail} shape="photo">
        {({ summary: unit, ...more }) => (
          <>
            <OnPhoto>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingEnd: 56 }}>
                <Pill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'} label={cat.unitStatus[unit.status] ?? ''} />
                <VisibilityPills item={unit} />
                {ofProject && <Pill label={tr('Photo of the project', 'الصورة للمشروع')} />}
              </View>
              <BigFigure label={t.price} value={formatMoney(unit.price, locale)} />
              <HeartButton kind={SavedTargetKind.Unit} id={unit.id} name={unit.code} isSaved={savedIds.has(unit.id)} />
            </OnPhoto>
            <Glass>
              <Thumbs photos={photos} chosen={chosen} onChoose={setChosen} />
              <View style={{ gap: 4 }}>
                <Txt code bold>{unit.code}</Txt>
                <UpdatedNote exact at={unit.updatedAtUtc} />
                <CommissionNote commission={unit.commission} />
              </View>
              <Facts
                items={[
                  { label: t.facts.area, value: mkt.areaSqm(unit.areaSqm) },
                  { label: t.facts.rooms, value: unit.bedrooms ?? '—' },
                  { label: t.facts.bathrooms, value: unit.bathrooms ?? '—' },
                  { label: t.facts.floor, value: unit.floor ?? '—' },
                  { label: t.payment, value: unit.downPayment === null ? t.terms(more.projectDownPaymentPercent, more.projectInstallmentYears) : `${formatMoney(unit.downPayment, locale, true)}${more.projectInstallmentYears === null ? '' : `${comma}${mkt.shareCard.years(more.projectInstallmentYears)}`}` },
                  { label: t.facts.delivery, value: more.projectDeliveryDate ? formatDay(more.projectDeliveryDate, locale) : t.noDate },
                  ...unitExtraFacts(more.extras, locale),
                ]}
              />
              {[unit.finishing, unit.view, more.description].some(Boolean) && <Txt look="small">{[unit.finishing, unit.view, more.description].filter(Boolean).join(comma)}</Txt>}
              {more.offers.map((offer) => (
                <Notice key={offer.id} tone="gold">
                  {[`${offer.title}${offer.offerPrice === null ? '' : `: ${formatMoney(offer.offerPrice, locale)}`}`, offer.endsAtUtc && t.ends(formatDay(offer.endsAtUtc, locale))].filter(Boolean).join(comma)}
                </Notice>
              ))}
            </Glass>
            <Actions unit={unit} />
            {more.drawing && <UnitDrawingCard drawing={more.drawing} />}
            {more.masterPlan && <MasterPlanCard masterPlan={more.masterPlan} building={more.extras?.building} />}
            <Calculator key={unit.id} price={unit.price} downPayment={unit.downPayment} downPercent={more.projectDownPaymentPercent} years={more.projectInstallmentYears} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

function Actions({ unit }: { unit: MarketplaceUnitCard }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const own = clientControlCopy[locale];
  const { can } = usePermissions();
  const [open, setOpen] = useState<'hold' | 'offer'>();
  const share = useShareUnit(unit.id);
  const ask = useAskAssistant({ developerTenantId: unit.developerId, projectId: unit.projectId, unitId: unit.id });
  const register = () => router.push(`/crm/register-lead?developerId=${unit.developerId}&projectId=${unit.projectId}&unitId=${unit.id}`);
  const isFree = unit.status === UnitStatus.Available;
  const error = share.error ?? ask.error;
  return (
    <Card>
      {error && <Notice tone="danger">{error}</Notice>}
      {can('pipeline.leads.create') && <Button variant="warm" icon={UserPlus} label={t.register} onPress={register} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {can('pipeline.leads.create') && isFree && (
          <>
            <Button small variant="glass" icon={Handshake} label={own.offer} onPress={() => setOpen('offer')} />
            <Button small variant="glass" icon={Clock} label={own.holdAsk} onPress={() => setOpen('hold')} />
          </>
        )}
        {can('broker_chat.send') && <Button small variant="glass" icon={MessageSquare} label={t.ask} busy={ask.busy} onPress={() => ask.run()} />}
        {can('marketplace.share_card') && <Button small variant="glass" icon={Share2} label={t.send} busy={share.busy} onPress={() => share.run()} />}
      </View>
      <Button variant="glass" label={marketplaceCopy[locale].actions.viewProject} onPress={() => router.push(`/marketplace/project/${unit.projectId}`)} />
      {open === 'hold' && <HoldRequestSheet unit={unit} onClose={() => setOpen(undefined)} />}
      {open === 'offer' && (
        <OfferClientSheet
          unit={unit}
          onClose={() => setOpen(undefined)}
          onRegister={() => {
            setOpen(undefined);
            register();
          }}
        />
      )}
    </Card>
  );
}
