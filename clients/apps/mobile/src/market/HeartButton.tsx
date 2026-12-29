import type { SavedTargetKindValue } from '@yallabroker/core';
import { marketCopy } from '@yallabroker/core/copy';
import Heart from 'lucide-react-native/icons/heart';
import { Pressable } from 'react-native';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { feel } from '../ui/feel';
import { Pop, Sparks, Squeeze } from '../ui/motion';
import { colors } from '../ui/theme';
import { useToggleSave } from './useMarket';

interface HeartButtonProps {
  kind: SavedTargetKindValue;
  id: string;
  name: string;
  isSaved: boolean;
}

/** Saves a project or a unit, over the corner of its photo. It fills before the server answers. */
export function HeartButton({ kind, id, name, isSaved }: HeartButtonProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const { can } = usePermissions();
  const toggle = useToggleSave(kind);
  if (!can('marketplace.saved.manage')) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isSaved ? t.unsave : t.save}: ${name}`}
      accessibilityState={{ selected: isSaved }}
      onPress={() => {
        feel('tap');
        toggle({ id, on: !isSaved });
      }}
      style={{ position: 'absolute', top: 8, end: 8 }}
    >
      {({ pressed }) => (
        <Squeeze pressed={pressed} amount={0.82} style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isSaved ? colors.vipGoldBg : 'rgba(255, 255, 255, 0.92)' }}>
          <Sparks on={isSaved} />
          <Pop key={String(isSaved)}>
            <Heart size={21} color={isSaved ? colors.heart : colors.slate900} fill={isSaved ? colors.heart : 'none'} />
          </Pop>
        </Squeeze>
      )}
    </Pressable>
  );
}
