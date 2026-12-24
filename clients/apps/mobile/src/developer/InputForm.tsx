import { router } from 'expo-router';
import { useState } from 'react';
import type { KeyboardTypeOptions } from 'react-native';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { Screen } from '../ui/Screen';
import { Select } from '../ui/Select';
import { DEVELOPER_KEY } from './queries';

export interface InputField<Name extends string> {
  name: Name;
  label: string;
  required?: boolean;
  number?: boolean;
  code?: boolean;
  /** Shows the options as buttons instead of a keyboard field. */
  options?: { value: string; label: string }[];
  /** Too many options for buttons: a list opens instead. */
  list?: boolean;
  multiline?: boolean;
}

interface InputFormProps<Name extends string> {
  title: string;
  labels: { save: string; cancel: string };
  fields: InputField<Name>[];
  initial: Partial<Record<Name, string>>;
  onSave: (values: Record<Name, string>) => Promise<unknown>;
}

const NUMERIC: KeyboardTypeOptions = 'decimal-pad';
const isNumber = (value: string) => Number.isFinite(Number(value)) && Number(value) >= 0;

/** A full-screen form for a project or a unit. */
export function InputForm<Name extends string>({ title, labels, fields, initial, onSave }: InputFormProps<Name>) {
  const [values, setValues] = useState(
    () => Object.fromEntries(fields.map(({ name, options }) => [name, initial[name] ?? options?.[0]?.value ?? ''])) as Record<Name, string>,
  );
  const save = useAction(() => onSave(values), { refresh: [DEVELOPER_KEY], onDone: () => router.back() });
  const valid = fields.every(({ name, required, number }) => {
    const value = values[name].trim();
    return value ? !number || isNumber(value) : !required;
  });

  return (
    <Screen title={title}>
      <Card style={{ gap: 14 }}>
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        {fields.map(({ name, label, number, code, options, list, multiline }) => {
          const onChange = (value: string) => setValues((current) => ({ ...current, [name]: value }));
          if (options && list) return <Select key={name} label={label} value={values[name]} options={options} onChange={onChange} />;
          return options ? (
            <Choices key={name} label={label} value={values[name]} options={options} onChange={onChange} />
          ) : (
            <Field key={name} label={label} code={code ?? number} value={values[name]} onChangeText={onChange} keyboardType={number ? NUMERIC : undefined} multiline={multiline} />
          );
        })}
      </Card>
      <Button label={labels.save} busy={save.busy} disabled={!valid} onPress={() => save.run()} />
    </Screen>
  );
}

export const textOrNull = (value: string) => value.trim() || null;
export const numberOrNull = (value: string) => (value.trim() ? Number(value) : null);
export const optionsOf = (names: Record<number, string>) => Object.entries(names).map(([value, label]) => ({ value, label }));
