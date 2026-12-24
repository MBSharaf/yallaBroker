import type { ReactNode } from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';

interface ConfirmModalProps {
  title: string;
  confirm: string;
  cancel: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}

/** Asks before an action that other people see. */
export function ConfirmModal({ title, confirm, cancel, busy, danger = false, onConfirm, onClose, children }: ConfirmModalProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      <Button variant={danger ? 'danger' : 'primary'} label={confirm} busy={busy} onPress={onConfirm} />
      <Button variant="glass" label={cancel} onPress={onClose} />
    </Sheet>
  );
}
