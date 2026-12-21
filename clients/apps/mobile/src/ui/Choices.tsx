import { View } from 'react-native';
import { Button } from './Button';
import { Txt } from './Txt';

interface ChoicesProps<Value> {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
}

/** Pick one of a few options. */
export function Choices<Value extends string | number>({ label, value, options, onChange }: ChoicesProps<Value>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 6 }}>
      <Txt look="small" bold>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((option) => (
          <Button key={option.value} small variant={option.value === value ? 'primary' : 'glass'} label={option.label} onPress={() => onChange(option.value)} />
        ))}
      </View>
    </View>
  );
}
