import { formatDate } from '@yallabroker/core';
import Lock from 'lucide-react-native/icons/lock';
import Share2 from 'lucide-react-native/icons/share-2';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import { useState } from 'react';
import { Share, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useLocale, useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Pill } from '../ui/Pill';
import { Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function CilPreview() {
  const { locale } = useLocale();
  const tr = useTr();
  const [lockedAt, setLockedAt] = useState<string>();

  if (!lockedAt) {
    return (
      <Screen title={tr('Register a Client', 'تسجيل عميل')} subtitle={tr('One tap saves the exact time.', 'ضغطة واحدة تحفظ الوقت بالضبط.')}>
        <Card>
          <Row label={tr('Client', 'العميل')} value={tr('Ahmed Hassan', 'أحمد حسن')} />
          <Row label={tr('Unit', 'الوحدة')} value="PC-V208" />
          <Row label={tr('Price', 'السعر')} value={tr('EGP 24.5M', '24.5 مليون ج.م')} />
        </Card>
        <Button icon={Lock} label={tr('Lock CIL', 'توثيق CIL')} onPress={() => setLockedAt(new Date().toISOString())} />
      </Screen>
    );
  }

  const time = formatDate(lockedAt, locale);
  return (
    <Screen title={tr('CIL Timestamp Locked', 'تم توثيق العميل')}>
      {/* Reanimated skips this when the phone asks for reduced motion. */}
      <Animated.View entering={ZoomIn.duration(350)} style={{ alignItems: 'center', padding: 12 }}>
        <View style={{ width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mintTint }}>
          <ShieldCheck size={56} color={colors.emeraldDeep} />
        </View>
      </Animated.View>
      <Card>
        <Pill tone="gold" label={tr('Sample record', 'سجل تجريبي')} />
        <Txt code look="heading">#CIL-4821</Txt>
        <Row label={tr('Client', 'العميل')} value={tr('Ahmed Hassan', 'أحمد حسن')} />
        <Row label={tr('Unit', 'الوحدة')} value="PC-V208" />
        <Row label={tr('Locked at', 'وقت التوثيق')} value={time} />
        <Row label={tr('Platform fee', 'رسوم المنصة')} value="0%" />
      </Card>
      <Button
        icon={Share2}
        label={tr('Share Certificate', 'مشاركة الشهادة')}
        onPress={() => void Share.share({ message: tr(`CIL-4821 locked at ${time}`, `تم توثيق CIL-4821 في ${time}`) })}
      />
      <Button variant="glass" label={tr('New Client', 'عميل جديد')} onPress={() => setLockedAt(undefined)} />
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Txt color={colors.slate600}>{label}</Txt>
      <Txt bold>{value}</Txt>
    </View>
  );
}
