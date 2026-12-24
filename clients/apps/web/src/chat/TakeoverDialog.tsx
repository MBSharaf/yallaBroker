import { catalogCopy, chatCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, useLocale } from '@yallabroker/ui';

interface TakeoverDialogProps {
  employeeName: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** Tells an employee what happens to the assistant before they answer in its place. */
export function TakeoverDialog({ employeeName, busy, onClose, onConfirm }: TakeoverDialogProps) {
  const { locale } = useLocale();
  const t = chatCopy(locale).join;
  return (
    <Modal open onClose={onClose} closeLabel={catalogCopy[locale].close} title={t.title} description={t.text(employeeName)}>
      <p className="mb-5 text-sm">{t.back}</p>
      <div className="s-chips">
        <GlassButton type="button" disabled={busy} onClick={onConfirm}>{t.confirm}</GlassButton>
        <GlassButton type="button" variant="glass" onClick={onClose}>{t.cancel}</GlassButton>
      </div>
    </Modal>
  );
}
