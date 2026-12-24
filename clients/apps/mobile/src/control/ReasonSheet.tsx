import { useState } from 'react';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Sheet } from '../ui/Sheet';

interface ReasonSheetProps {
  title: string;
  text?: string;
  label: string;
  confirm: string;
  maxLength: number;
  minLength?: number;
  danger?: boolean;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (text: string) => void;
}

/** Asks for a few words before sending an answer or a refusal. */
export function ReasonSheet({ title, text, label, confirm, maxLength, minLength = 1, danger = true, busy, error, onClose, onConfirm }: ReasonSheetProps) {
  const [value, setValue] = useState('');
  return (
    <Sheet title={title} text={text} onClose={onClose}>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label={label} value={value} onChangeText={setValue} maxLength={maxLength} multiline />
      <Button variant={danger ? 'danger' : 'primary'} label={confirm} busy={busy} disabled={value.trim().length < minLength} onPress={() => onConfirm(value.trim())} />
    </Sheet>
  );
}
