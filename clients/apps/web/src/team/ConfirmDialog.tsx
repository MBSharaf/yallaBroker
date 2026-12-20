import { GlassButton, Modal, Notice, useLocale } from '@yallabroker/ui';
import { teamCopy } from '@yallabroker/core/copy';

interface ConfirmDialogProps {
  title: string;
  text: string;
  confirmLabel: string;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ title, text, confirmLabel, busy, error, onClose, onConfirm }: ConfirmDialogProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={title} description={text}>
      <div className="flex flex-col gap-5">
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex justify-end gap-3">
          <GlassButton variant="glass" onClick={onClose}>
            {t.cancel}
          </GlassButton>
          <GlassButton variant="danger" disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </GlassButton>
        </div>
      </div>
    </Modal>
  );
}
