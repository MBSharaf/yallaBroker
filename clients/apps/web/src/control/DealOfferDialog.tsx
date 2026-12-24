import { useQuery } from '@tanstack/react-query';
import { canOfferDealFor, crmApi, errorMessage, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, TextField, useLocale } from '@yallabroker/ui';
import { onFields } from '../account/onFields';
import { CRM_KEY, crmLeadsQuery } from '../crm/queries';
import { textOrNull } from '../developer/formValues';
import { useAction } from '../session/useAction';

interface DealOfferDialogProps {
  /** A unit from the market. The broker then chooses one of their clients on its project. */
  unit?: { id: string; code: string; projectId: string; price: number };
  /** A client from the pipeline, with the unit they are registered on. */
  lead?: LeadSummary;
  onClose: () => void;
  onRegister?: () => void;
}

/** A broker offers a deal to the developer, who answers within 7 days. */
export function DealOfferDialog({ unit, lead, onClose, onRegister }: DealOfferDialogProps) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const found = useQuery({ ...crmLeadsQuery({ projectId: unit?.projectId }), enabled: !lead });
  const clients = lead ? [lead] : (found.data?.items ?? []).filter(canOfferDealFor);
  const offer = useAction(crmApi.offerDeal, { done: t.offerSent, refresh: [CRM_KEY], onDone: onClose });
  const hasNoClient = !lead && found.isSuccess && clients.length === 0;
  return (
    <Modal open onClose={onClose} closeLabel={t.close} title={unit ? t.offerTitle(unit.code) : t.offerTitleClient(lead?.customerFullName ?? '')} description={t.offerText}>
      {hasNoClient ? (
        <div className="flex flex-col items-start gap-5">
          <Notice tone="gold">{t.offerNoClient}</Notice>
          {onRegister && <GlassButton type="button" onClick={onRegister}>{t.offerRegister}</GlassButton>}
        </div>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={onFields<'leadId' | 'value' | 'note'>(({ leadId, value, note }) =>
            offer.run({ leadId: lead?.id ?? leadId, unitId: unit?.id ?? lead?.unitId ?? null, dealValue: Number(value), note: textOrNull(note) }))}
        >
          {(offer.error || found.error) && <Notice tone="danger">{offer.error ?? errorMessage(found.error, locale)}</Notice>}
          {!lead && (
            <SelectField name="leadId" label={t.offerClient} options={clients.map((client) => ({ value: client.id, label: `${client.customerFullName} · ${client.referenceCode}` }))} />
          )}
          <TextField name="value" type="number" min={0} step="0.01" label={t.offerValue} defaultValue={unit?.price ?? lead?.customerBudget ?? ''} />
          <TextField name="note" label={t.offerNote} hint={t.offerNoteHint} maxLength={2000} />
          <GlassButton type="submit" disabled={offer.busy || clients.length === 0}>{t.offerSend}</GlassButton>
        </form>
      )}
    </Modal>
  );
}
