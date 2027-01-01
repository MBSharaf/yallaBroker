import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Avatar } from './Avatar';
import { colors } from './theme';
import { Txt } from './Txt';
import { useRoom } from './useRoom';

interface RowProps {
  title: string;
  lines: (string | null | undefined | false)[];
  /** Shows the letters of this name first. */
  avatar?: string;
  /** What to say about it on the other side, such as its status. */
  end?: ReactNode;
  accessibilityLabel?: string;
  onPress: () => void;
}

/** One line of a list that opens something. */
export function Row({ title, lines, avatar, end, accessibilityLabel, onPress }: RowProps) {
  const { rtl } = useLocale();
  const below = useRoom().tight && end;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 14, paddingVertical: 8, backgroundColor: pressed ? colors.tile : undefined })}
    >
      {avatar !== undefined && <Avatar name={avatar} />}
      <View style={{ flex: 1, gap: 1 }}>
        <Txt bold>{title}</Txt>
        {lines.map((line) => line && <Txt key={line} look="small" color={colors.slate600}>{line}</Txt>)}
        {below && <View style={{ alignItems: 'flex-start', paddingTop: 4 }}>{end}</View>}
      </View>
      {!below && (end ?? <ChevronLeft size={18} color={colors.slate500} style={rtl ? undefined : { transform: [{ scaleX: -1 }] }} />)}
    </Pressable>
  );
}
