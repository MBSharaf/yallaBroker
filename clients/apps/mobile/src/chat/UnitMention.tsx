import { formatMoney, resolveUrl, UnitStatus, type ReferencedUnitPreview } from '@yallabroker/core';
import { catalogCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import Building2 from 'lucide-react-native/icons/building-2';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { tileStyles, useTileWidth } from './tile';
import { useSteadyUrl } from './useSteadyUrl';

const TILE_EDGES = 16;
const WIDE_SHAPE = 16 / 9;
const SMALL_PHOTO = 60;

interface UnitMentionProps {
  unit: ReferencedUnitPreview;
  reader: 'developer' | 'broker';
  /** One of several units: the photo is small and beside the facts. */
  small: boolean;
}

/** A unit that a message talks about. A press opens it in the app. */
export function UnitMention({ unit, reader, small }: UnitMentionProps) {
  const { locale } = useLocale();
  const width = useTileWidth();
  const market = marketplaceCopy[locale];
  // The company shows brokers only a summary of the project: no unit code and no status, and the project's page instead of the unit's.
  const isSummary = unit.isSummaryOnly && reader === 'broker';
  const name = [unit.projectName, isSummary ? null : unit.unitCode].filter(Boolean).join(' · ');
  const facts = [market.areaSqm(unit.areaSqm), unit.bedrooms === null ? null : market.rooms(unit.bedrooms)].filter(Boolean).join(locale === 'ar' ? '، ' : ', ');
  const path = reader === 'developer' ? `/unit/${unit.unitId}` : isSummary ? `/marketplace/project/${unit.projectId}` : `/marketplace/unit/${unit.unitId}`;
  const inside = width - TILE_EDGES;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${marketCopy[locale].details}: ${name}`}
      onPress={() => router.push(path as never)}
      style={({ pressed }) => [tileStyles.tile, small ? tileStyles.row : styles.column, { width }, pressed && tileStyles.pressed]}
    >
      <UnitPhoto url={unit.photoUrl} width={small ? SMALL_PHOTO : inside} height={small ? SMALL_PHOTO : Math.round(inside / WIDE_SHAPE)} />
      <View style={small && styles.beside}>
        <Txt look="small" bold numberOfLines={2}>{name}</Txt>
        <Txt look="small" bold color={colors.mintInk}>{formatMoney(unit.price, locale)}</Txt>
        <Txt look="small" color={colors.slate600}>{facts}</Txt>
        {isSummary ? <Pill label={market.summaryOnlyBadge} /> : <Pill tone={unit.status === UnitStatus.Available ? 'success' : 'neutral'} label={catalogCopy[locale].unitStatus[unit.status] ?? ''} />}
      </View>
    </Pressable>
  );
}

/** Without a photo, a quiet building shows. */
function UnitPhoto({ url: newest, width, height }: { url: string | null | undefined; width: number; height: number }) {
  const { url, broken, onError } = useSteadyUrl(newest);
  return (
    <View style={[styles.photo, { width, height }]}>
      {url && !broken ? <Image source={{ uri: resolveUrl(url) }} resizeMode="cover" onError={onError} style={{ width, height }} /> : <Building2 size={24} color={colors.slate500} />}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 8 },
  beside: { flex: 1 },
  photo: { borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tile },
});
