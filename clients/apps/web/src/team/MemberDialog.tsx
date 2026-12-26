import { Tabs } from '@base-ui/react/tabs';
import { useQuery } from '@tanstack/react-query';
import { teamCopy } from '@yallabroker/core/copy';
import { Modal, SegmentedTabs, useLocale } from '@yallabroker/ui';
import { UpgradeCard } from '../portal/PlanGate';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { MemberActivityList } from './MemberActivityList';
import { MemberProfileForm } from './MemberProfileForm';
import { OverridesForm } from './OverridesForm';
import { memberQuery } from './queries';

interface MemberDialogProps {
  membershipId: string;
  onClose: () => void;
}

export function MemberDialog({ membershipId, onClose }: MemberDialogProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, locked } = usePermissions();
  const member = useQuery(memberQuery(membershipId));
  const tabs = [
    { value: 'profile', label: t.member.profile },
    ...(can('roles.assign_permissions')
      ? [{ value: 'permissions', label: t.member.permissions }]
      : []),
    ...(can('team.activity.view') ? [{ value: 'activity', label: t.member.activity }] : []),
  ];

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      closeLabel={t.close}
      title={member.data?.fullName ?? ''}
      description={member.data?.email}
    >
      <QueryView query={member}>
        {(data) => (
          <Tabs.Root defaultValue="profile">
            <SegmentedTabs label={t.member.sections} options={tabs} />
            <Tabs.Panel value="profile" className="mt-6">
              <MemberProfileForm member={data} onClose={onClose} />
            </Tabs.Panel>
            <Tabs.Panel value="permissions" className="mt-6">
              {locked('custom_permissions') ? <UpgradeCard feature="custom_permissions" /> : <OverridesForm member={data} />}
            </Tabs.Panel>
            <Tabs.Panel value="activity" className="mt-6">
              <MemberActivityList membershipId={membershipId} />
            </Tabs.Panel>
          </Tabs.Root>
        )}
      </QueryView>
    </Modal>
  );
}
