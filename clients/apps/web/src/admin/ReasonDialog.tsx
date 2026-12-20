import { CheckboxField, GlassButton, Modal, Notice, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { adminCopy } from '@yallabroker/core/copy';

interface ReasonDialogProps {
  kind: 'reject' | 'suspend';
  busy: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (reason: string, allowResubmission: boolean) => void;
}

export function ReasonDialog({ kind, busy, error, onClose, onConfirm }: ReasonDialogProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale];
  const rejecting = kind === 'reject';
  return (
    <Modal
      open
      onClose={onClose}
      closeLabel={t.close}
      title={rejecting ? t.detail.rejectTitle : t.detail.suspendTitle}
      description={rejecting ? t.detail.rejectText : t.detail.suspendText}
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={onFields<'reason' | 'again'>(({ reason, again }) => onConfirm(reason, again === 'on'))}
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <TextField name="reason" label={t.detail.reason} minLength={5} maxLength={1000} required autoFocus />
        {rejecting && <CheckboxField name="again" label={t.detail.allowResubmission} defaultChecked />}
        <GlassButton type="submit" variant="danger" disabled={busy}>
          {rejecting ? t.detail.reject : t.detail.suspend}
        </GlassButton>
      </form>
    </Modal>
  );
}
