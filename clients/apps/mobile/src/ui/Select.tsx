import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { feel } from './feel';
import { Sheet } from './Sheet';
import { colors, radius } from './theme';
import { Txt } from './Txt';

interface SelectProps<Value> {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
  /** Shown while nothing is picked. */
  placeholder?: string;
}

/** Pick one of many options, from a list that comes up from the bottom. */
export function Select<Value extends string | number>({ label, value, options, onChange, placeholder }: SelectProps<Value>) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value)?.label;
  return (
    <View style={{ gap: 6, flexGrow: 1 }}>
      <Txt look="small" bold>{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current ?? placeholder ?? ''}`} onPress={() => setOpen(true)} style={styles.field}>
        <Txt numberOfLines={1} color={current ? colors.slate900 : colors.slate500} style={{ flex: 1 }}>{current ?? placeholder ?? ''}</Txt>
        <ChevronDown size={18} color={colors.slate600} />
      </Pressable>
      {open && (
        <Sheet title={label} onClose={() => setOpen(false)}>
          {options.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: option.value === value }}
              accessibilityLabel={option.label}
              onPress={() => {
                feel('pick');
                onChange(option.value);
                setOpen(false);
              }}
              style={[styles.option, option.value === value && { backgroundColor: colors.mint }]}
            >
              <Txt bold={option.value === value} style={{ flex: 1 }}>{option.label}</Txt>
              {option.value === value && <Check size={18} color={colors.mintInk} />}
            </Pressable>
          ))}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.rim, borderRadius: radius.input, backgroundColor: colors.white, paddingHorizontal: 14 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.white },
});
