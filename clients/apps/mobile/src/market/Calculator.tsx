import { formatMoney, formatPercent } from '@yallabroker/core';
import { marketCopy } from '@yallabroker/core/copy';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Facts } from '../ui/Facts';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const PAYMENTS_PER_YEAR = 4;
const DOWN = { min: 0, max: 50, step: 5 };
const YEARS = { min: 1, max: 12, step: 1 };

interface CalculatorProps {
  price: number;
  /** The down payment of the unit itself. It wins over the share that its project asks for. */
  downPayment: number | null;
  downPercent: number | null;
  years: number | null;
}

/** Works out an instalment for a client, from the developer's own terms. */
export function Calculator({ price, downPayment, downPercent, years }: CalculatorProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const [down, setDown] = useState(Math.min(DOWN.max, Math.round(downPayment && price > 0 ? (downPayment / price) * 100 : (downPercent ?? 10))));
  const [length, setLength] = useState(Math.min(YEARS.max, years ?? 8));
  const first = (price * down) / 100;
  const quarterly = (price - first) / (length * PAYMENTS_PER_YEAR);
  return (
    <Card>
      <Txt look="heading">{t.calculator}</Txt>
      <Stepper label={t.down} text={formatPercent(down)} value={down} {...DOWN} onChange={setDown} />
      <Stepper label={t.years} text={String(length)} value={length} {...YEARS} onChange={setLength} />
      <Facts items={[{ label: t.firstPayment, value: formatMoney(Math.round(first), locale) }, { label: t.quarterly, value: formatMoney(Math.round(quarterly), locale) }]} />
      <Txt look="small" color={colors.slate600}>{t.calcNote}</Txt>
    </Card>
  );
}

function Stepper({ label, text, value, min, max, step, onChange }: { label: string; text: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const tr = useTr();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Txt style={{ flex: 1 }}>{label}</Txt>
      <IconButton icon={Minus} label={`${tr('Less', 'أقل')}: ${label}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <Txt bold accessibilityLiveRegion="polite" style={{ minWidth: 46, textAlign: 'center' }}>{text}</Txt>
      <IconButton icon={Plus} label={`${tr('More', 'أكتر')}: ${label}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}
