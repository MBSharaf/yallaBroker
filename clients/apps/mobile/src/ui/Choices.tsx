import { ScrollView, View } from 'react-native';
import { Button } from './Button';
import { feel } from './feel';
import { Txt } from './Txt';

interface ChoicesProps<Value> {
  label: string;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
  /** One line that slides, for the sections of a screen. Without it the options wrap. */
  line?: boolean;
}

/** Pick one of a few options. */
export function Choices<Value extends string | number>({ label, value, options, onChange, line = false }: ChoicesProps<Value>) {
  const buttons = options.map((option) => (
    <Button key={option.value} small selected={option.value === value} variant={option.value === value ? 'primary' : 'glass'} label={option.label} onPress={() => {
      if (option.value !== value) feel('pick');
      onChange(option.value);
    }} />
  ));
  if (line) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {buttons}
      </ScrollView>
    );
  }
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 6 }}>
      <Txt look="small" bold>{label}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{buttons}</View>
    </View>
  );
}
