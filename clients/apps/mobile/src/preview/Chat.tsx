import { router } from 'expo-router';
import Lock from 'lucide-react-native/icons/lock';
import Send from 'lucide-react-native/icons/send';
import { useState } from 'react';
import { View } from 'react-native';
import { useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Pill } from '../ui/Pill';
import { Screen } from '../ui/Screen';
import { colors, radius } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function ChatPreview() {
  const tr = useTr();
  const [draft, setDraft] = useState('');
  const [questions, setQuestions] = useState<{ id: string; text: string }[]>([]);
  const send = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setQuestions((current) => [...current, { id: `q-${Date.now()}-${current.length}`, text: trimmed }]);
    setDraft('');
  };
  return (
    <Screen title={tr('Palm Crest AI Agent', 'مساعد بالم كريست الذكي')} action={<Pill tone="success" label={tr('Live 24/7', 'متاح 24/7')} />}>
      <Bubble text={tr('Hello. I am an AI assistant. Ask me about units and prices.', 'أهلًا. أنا مساعد ذكي. اسألني عن الوحدات والأسعار.')} />
      {questions.map((question) => (
        <View key={question.id} style={{ gap: 12 }}>
          <Bubble mine text={question.text} />
          <Card style={{ backgroundColor: 'rgba(209, 231, 221, 0.6)' }}>
            <Txt>{tr('Unit PC-A104 (165 m²) is available at EGP 8.95M, 10% down over 8 years.', 'الوحدة PC-A104 (165 م²) متاحة بسعر 8.95 مليون جنيه، مقدم 10% على 8 سنوات.')}</Txt>
            <Button icon={Lock} label={tr('Lock CIL Now', 'وثّق العميل الآن')} onPress={() => router.push('/preview/cils')} />
          </Card>
        </View>
      ))}
      <Field label={tr('Your question', 'سؤالك')} value={draft} onChangeText={setDraft} />
      <Button icon={Send} label={tr('Send', 'إرسال')} disabled={!draft.trim()} onPress={send} />
    </Screen>
  );
}

function Bubble({ text, mine = false }: { text: string; mine?: boolean }) {
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '85%',
        padding: 14,
        borderRadius: radius.panel,
        backgroundColor: mine ? colors.white : 'rgba(209, 231, 221, 0.6)',
        borderWidth: 1,
        borderColor: colors.glassBorder,
      }}
    >
      <Txt>{text}</Txt>
    </View>
  );
}
