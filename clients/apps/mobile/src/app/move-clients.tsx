import { useQuery } from '@tanstack/react-query';
import { clientControl, MembershipStatus } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { allLeadsQuery, CRM_KEY, membersQuery } from '../control/queries';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Notice } from '../ui/Pill';
import { Screen } from '../ui/Screen';
import { Select } from '../ui/Select';
import { Txt } from '../ui/Txt';

/** Gives the clients of an employee, such as one who left, to a colleague. */
export default function MoveClientsScreen() {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const members = useQuery(membersQuery).data ?? [];
  const leads = useQuery(allLeadsQuery).data?.items ?? [];
  const [fromUserId, setFrom] = useState('');
  const [toUserId, setTo] = useState('');
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState('');
  const move = useAction(() => clientControl.moveClients({ fromUserId, toUserId }), {
    refresh: [CRM_KEY],
    onDone: ({ clients, deals }) => {
      setDone(t.moved(clients, deals));
      setFrom('');
      setTo('');
      setAsking(false);
    },
  });
  // A deleted employee is no longer in the team, but their clients still carry the name.
  const owners = new Map(members.map((member) => [member.userId, member.status === MembershipStatus.Active ? member.fullName : `${member.fullName} (${t.inactive})`]));
  for (const lead of leads) if (!owners.has(lead.brokerUserId)) owners.set(lead.brokerUserId, `${lead.brokerDisplayName} (${t.inactive})`);
  const active = members.filter((member) => member.status === MembershipStatus.Active && member.userId !== fromUserId);
  return (
    <Screen title={t.moveTitle} subtitle={t.moveText}>
      <Card style={{ gap: 14 }}>
        {done !== '' && <Notice tone="success">{done}</Notice>}
        {move.error && <Notice tone="danger">{move.error}</Notice>}
        <Select
          label={t.moveFrom}
          placeholder={t.moveChoose}
          value={fromUserId}
          options={[...owners].map(([value, label]) => ({ value, label }))}
          onChange={(value) => {
            setFrom(value);
            setDone('');
            if (value === toUserId) setTo('');
          }}
        />
        <Select label={t.moveTo} placeholder={t.moveChoose} value={toUserId} options={active.map((member) => ({ value: member.userId, label: member.fullName }))} onChange={setTo} />
        <Button label={t.moveConfirm} disabled={!fromUserId || !toUserId} onPress={() => setAsking(true)} />
      </Card>
      {asking && (
        <ConfirmModal title={t.moveConfirm} confirm={t.moveConfirm} cancel={t.close} busy={move.busy} onClose={() => setAsking(false)} onConfirm={() => move.run()}>
          <Txt>{owners.get(fromUserId)} ← {active.find((member) => member.userId === toUserId)?.fullName}</Txt>
        </ConfirmModal>
      )}
    </Screen>
  );
}
