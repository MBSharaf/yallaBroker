import { useQueryClient } from '@tanstack/react-query';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { askForPush, markPushAsked, syncPushDevice } from '../session/pushDevice';
import { useAction } from '../session/useAction';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Txt } from '../ui/Txt';
import { PHONE_ALERTS_KEY } from './queries';

/** Says why, before the phone's own question. Any answer is final: the settings of the notifications stay the way back. */
export function AskForAlerts() {
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const t = notificationsCopy[locale].phone;
  const reload = () => queryClient.invalidateQueries({ queryKey: PHONE_ALERTS_KEY });
  const turnOn = useAction(() => askForPush(locale), {
    refresh: [PHONE_ALERTS_KEY],
    // The answer closes the window. Reaching the server goes on behind it.
    onDone: () => void syncPushDevice(locale).then(reload),
    alertError: true,
  });
  return (
    <ConfirmModal
      title={t.askTitle}
      confirm={t.turnOn}
      cancel={t.askLater}
      busy={turnOn.busy}
      onConfirm={() => turnOn.run()}
      onClose={() => void markPushAsked().then(reload)}
    >
      <Txt>{t.askText}</Txt>
    </ConfirmModal>
  );
}
