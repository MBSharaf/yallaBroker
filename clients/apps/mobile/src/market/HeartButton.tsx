import type { SavedTargetKindValue } from '@yallabroker/core';
import { marketCopy } from '@yallabroker/core/copy';
import Heart from 'lucide-react-native/icons/heart';
import { Pressable } from 'react-native';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { colors } from '../ui/theme';
import { useToggleSave } from './useMarket';

interface HeartButtonProps {
  kind: SavedTargetKindValue;
  id: string;
  name: string;
  isSaved: boolean;
}

/** Saves a project or a unit, over the corner of its photo. */
export function HeartButton({ kind, id, name, isSaved }: HeartButtonProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const { can } = usePermissions();
  const toggle = useToggleSave(kind, id, isSaved);
  if (!can('marketplace.saved.manage')) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isSaved ? t.unsave : t.save}: ${name}`}
      accessibilityState={{ selected: isSaved, busy: toggle.busy }}
      disabled={toggle.busy}
      onPress={() => toggle.run()}
      style={{ position: 'absolute', top: 8, end: 8, width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isSaved ? colors.vipGoldBg : 'rgba(255, 255, 255, 0.92)' }}
    >
      <Heart size={21} color={isSaved ? colors.heart : colors.slate900} fill={isSaved ? colors.heart : 'none'} />
    </Pressable>
  );
}
