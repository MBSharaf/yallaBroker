import { formatDate, type CrmNote } from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { CRM_KEY } from '../control/queries';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Field } from '../ui/Field';
import { Notice, Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

interface NotesCardProps {
  notes: CrmNote[];
  /** Only a developer can keep a note inside the company. */
  isDeveloper: boolean;
  onAdd: (note: { content: string; isInternal: boolean }) => Promise<unknown>;
}

/** The notes on a client or a deal. */
export function NotesCard({ notes, isDeveloper, onAdd }: NotesCardProps) {
  const { locale } = useLocale();
  const t = crmCopy[locale].notes;
  const [text, setText] = useState('');
  const [reader, setReader] = useState<'shared' | 'internal'>('shared');
  const add = useAction(() => onAdd({ content: text.trim(), isInternal: isDeveloper && reader === 'internal' }), {
    refresh: [CRM_KEY],
    onDone: () => {
      setText('');
      setReader('shared');
    },
  });
  return (
    <Card>
      <Txt look="heading">{t.title}</Txt>
      {notes.map((note) => (
        <View key={note.id} style={{ gap: 3, borderRadius: 16, padding: 12, backgroundColor: colors.tile }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Txt look="small" bold style={{ flex: 1 }}>{note.authorDisplayName}</Txt>
            {note.isInternal && <Pill tone="gold" label={t.internalBadge} />}
          </View>
          <Txt>{note.content}</Txt>
          <Txt look="small" color={colors.slate600}>{formatDate(note.createdAtUtc, locale)}</Txt>
        </View>
      ))}
      {add.error && <Notice tone="danger">{add.error}</Notice>}
      <Field label={t.placeholder} value={text} onChangeText={setText} multiline />
      {isDeveloper && <Choices label={locale === 'ar' ? 'مين يشوفها؟' : 'Who can read it?'} value={reader} onChange={setReader} options={[{ value: 'shared', label: t.sharedBadge }, { value: 'internal', label: t.internalBadge }]} />}
      <Button small label={t.addButton} busy={add.busy} disabled={!text.trim()} onPress={() => add.run()} />
    </Card>
  );
}
