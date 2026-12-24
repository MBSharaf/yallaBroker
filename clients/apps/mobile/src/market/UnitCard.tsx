import { formatMoney, SavedTargetKind, UnitStatus, type MarketplaceUnitCard } from '@yallabroker/core';
import { catalogCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Card } from '../ui/Card';
import { Photo } from '../ui/Photo';
import { Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { CommissionNote } from './CommissionNote';
import { HeartButton } from './HeartButton';
import { UpdatedNote } from './UpdatedNote';
import { VisibilityPills } from './VisibilityPills';

/** A unit in the market: photo, price, facts, commission and how fresh it is. The whole card opens the unit. */
export function UnitCard({ unit, isSaved }: { unit: MarketplaceUnitCard; isSaved: boolean }) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  const mkt = marketplaceCopy[locale];
  const comma = locale === 'ar' ? '، ' : ', ';
  const facts = [cat.unitTypes[unit.unitType], unit.bedrooms === null ? null : mkt.rooms(unit.bedrooms), mkt.areaSqm(unit.areaSqm), unit.floor === null ? null : t.floor(unit.floor)].filter(Boolean);
  const special = unit.isPrivateVipAccess || unit.isEarlyAccessActive;
  return (
    <Card style={{ padding: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${t.details}: ${unit.code}`} onPress={() => router.push(`/marketplace/unit/${unit.id}`)} style={({ pressed }) => ({ gap: 10, opacity: pressed ? 0.8 : 1 })}>
        <Photo url={unit.coverImageUrl} label={`${unit.projectName}, ${unit.code}`} />
        <View style={{ position: 'absolute', top: 10, start: 10, end: 62, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'} label={cat.unitStatus[unit.status] ?? ''} />
          {special && <VisibilityPills item={unit} />}
        </View>
        <View style={{ gap: 2, paddingHorizontal: 4, paddingBottom: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <Txt look="heading" accessibilityRole="text">{formatMoney(unit.price, locale)}</Txt>
            <Txt code look="small" color={colors.slate600}>{unit.code}</Txt>
          </View>
          <Txt look="small" bold>{facts.join(comma)}</Txt>
          <Txt look="small" color={colors.slate600}>{[unit.projectName, unit.district, unit.city].join(comma)}</Txt>
          <CommissionNote commission={unit.commission} />
          <UpdatedNote at={unit.updatedAtUtc} />
        </View>
      </Pressable>
      <View pointerEvents="box-none" style={{ position: 'absolute', top: 12, left: 12, right: 12 }}>
        <HeartButton kind={SavedTargetKind.Unit} id={unit.id} name={unit.code} isSaved={isSaved} />
      </View>
    </Card>
  );
}
