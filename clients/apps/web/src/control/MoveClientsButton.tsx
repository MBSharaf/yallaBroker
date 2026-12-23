import { useQuery } from '@tanstack/react-query';
import { clientControl, MembershipStatus, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { GlassButton, Modal, Notice, SelectField, useLocale, useToast } from '@yallabroker/ui';
import { Users } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { onFields } from '../account/onFields';
import { CRM_KEY } from '../crm/queries';
import { useAction } from '../session/useAction';
import { membersQuery } from '../team/queries';

/** Gives the clients of an employee, such as one who left, to a colleague. */
export function MoveClientsButton({ leads }: { leads: LeadSummary[] }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const notify = useToast();
  const [open, setOpen] = useState(false);
  const members = useQuery({ ...membersQuery(''), enabled: open }).data ?? [];
  const move = useAction(clientControl.moveClients, {
    refresh: [CRM_KEY],
    onDone: ({ clients, deals }) => {
      notify(t.moved(clients, deals));
      setOpen(false);
    },
  });
  // A deleted employee is no longer in the team, but their clients still carry the name.
  const owners = new Map(members.map((member) => [member.userId, member.status === MembershipStatus.Active ? member.fullName : `${member.fullName} (${t.inactive})`]));
  for (const lead of leads) if (!owners.has(lead.brokerUserId)) owners.set(lead.brokerUserId, `${lead.brokerDisplayName} (${t.inactive})`);
  const choose = { value: '', label: t.moveChoose };
  return (
    <>
      <GlassButton type="button" variant="glass" onClick={() => setOpen(true)}>
        <Users aria-hidden className="size-4" />
        {t.move}
      </GlassButton>
      <Modal open={open} onClose={() => setOpen(false)} closeLabel={t.close} title={t.moveTitle} description={t.moveText}>
        <form className="flex flex-col gap-5" onSubmit={onFields<'fromUserId' | 'toUserId'>((fields) => move.run(fields))}>
          {move.error && <Notice tone="danger">{move.error}</Notice>}
          <SelectField name="fromUserId" required label={t.moveFrom} options={[choose, ...[...owners].map(([value, label]) => ({ value, label }))]} />
          <SelectField
            name="toUserId"
            required
            label={t.moveTo}
            options={[choose, ...members.filter((member) => member.status === MembershipStatus.Active).map((member) => ({ value: member.userId, label: member.fullName }))]}
          />
          <GlassButton type="submit" disabled={move.busy}>{t.moveConfirm}</GlassButton>
        </form>
      </Modal>
    </>
  );
}
