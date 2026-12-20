import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Pill } from '../ui/Pill';
import { LocaleButton, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const PROJECTS = [
  { id: 'palm', en: 'Palm Crest East', ar: 'بالم كريست إيست', area: 'cairo', price: 6.75, units: 42 },
  { id: 'gate', en: 'East Gate', ar: 'إيست جيت', area: 'cairo', price: 8.2, units: 27 },
  { id: 'bay', en: 'Bay View', ar: 'باي فيو', area: 'coast', price: 7.9, units: 31 },
] as const;

export default function InventoryPreview() {
  const tr = useTr();
  const [area, setArea] = useState('all');
  const [search, setSearch] = useState('');
  const areas = [
    { id: 'all', label: tr('All', 'الكل') },
    { id: 'cairo', label: tr('New Cairo', 'القاهرة الجديدة') },
    { id: 'coast', label: tr('North Coast', 'الساحل الشمالي') },
  ];
  const shown = PROJECTS.filter(
    (project) =>
      (area === 'all' || project.area === area) &&
      `${project.en} ${project.ar}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Screen title={tr('Inventory', 'المخزون')} subtitle={tr('Design preview, sample data', 'معاينة التصميم، بيانات تجريبية')} action={<LocaleButton />}>
      <Field label={tr('Search projects', 'ابحث عن مشروع')} value={search} onChangeText={setSearch} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {areas.map(({ id, label }) => (
          <Button key={id} small variant={area === id ? 'primary' : 'glass'} label={label} onPress={() => setArea(id)} />
        ))}
      </ScrollView>
      <Card hero>
        <Pill tone="gold" label={tr('48h VIP Launch', 'إطلاق VIP قبل السوق بـ48 ساعة')} />
        <Txt look="heading" color={colors.white}>{tr('Zayed Heights III', 'زايد هايتس 3')}</Txt>
        <Txt color={colors.mintTint}>{tr('From EGP 9.8M · 10% down', 'من 9.8 مليون ج.م · مقدم 10%')}</Txt>
      </Card>
      {shown.map((project) => {
        const name = tr(project.en, project.ar);
        return (
          <Card key={project.id}>
            <Txt look="heading">{name}</Txt>
            <Txt color={colors.slate600}>
              {tr(`From EGP ${project.price}M · ${project.units} units`, `من ${project.price} مليون ج.م · ${project.units} وحدة`)}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button small label={tr('Ask AI Agent', 'اسأل المساعد')} accessibilityLabel={`${tr('Ask AI Agent', 'اسأل المساعد')}: ${name}`} onPress={() => router.push('/preview/chat')} />
              <Button small variant="glass" label={tr('Submit CIL', 'تسجيل CIL')} accessibilityLabel={`${tr('Submit CIL', 'تسجيل CIL')}: ${name}`} onPress={() => router.push('/preview/cils')} />
            </View>
          </Card>
        );
      })}
      {shown.length === 0 && <Txt color={colors.slate600}>{tr('No project matches.', 'لا يوجد مشروع مطابق.')}</Txt>}
    </Screen>
  );
}
