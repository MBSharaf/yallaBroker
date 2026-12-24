import { formatDay } from '@yallabroker/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale, useTr } from '../session/locale';
import { Select } from '../ui/Select';

const DAYS = 30;
const HOURS = Array.from({ length: 15 }, (_, index) => index + 8);

/** The moment that a day from today and an hour stand for. */
export function momentOf(now: number, day: number, hour: number) {
  const date = new Date(now);
  date.setDate(date.getDate() + day);
  date.setHours(hour, 0, 0, 0);
  return date;
}

export interface When {
  day: number;
  hour: number;
}

/** A day in the next month and an hour, with two taps instead of a keyboard. */
export function WhenPicker({ value, onChange }: { value: When; onChange: (value: When) => void }) {
  const { locale } = useLocale();
  const tr = useTr();
  const [now] = useState(Date.now);
  const dayName = (day: number) => (day === 0 ? tr('Today', 'النهارده') : day === 1 ? tr('Tomorrow', 'بكرة') : formatDay(momentOf(now, day, 12).toISOString(), locale));
  const hourName = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? tr('AM', 'ص') : tr('PM', 'م')}`;
  // An hour that has passed cannot be picked for today.
  const hours = HOURS.filter((hour) => momentOf(now, value.day, hour).getTime() > now);
  const changeDay = (day: number) => {
    const open = HOURS.filter((hour) => momentOf(now, day, hour).getTime() > now);
    onChange({ day, hour: open.includes(value.hour) ? value.hour : (open[0] ?? value.hour) });
  };
  const firstDay = momentOf(now, 0, 22).getTime() > now ? 0 : 1;
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1.4 }}>
        <Select label={tr('Day', 'اليوم')} value={value.day} onChange={changeDay} options={Array.from({ length: DAYS }, (_, index) => ({ value: index + firstDay, label: dayName(index + firstDay) }))} />
      </View>
      <View style={{ flex: 1 }}>
        <Select label={tr('Hour', 'الساعة')} value={value.hour} onChange={(hour) => onChange({ ...value, hour })} options={hours.map((hour) => ({ value: hour, label: hourName(hour) }))} />
      </View>
    </View>
  );
}
