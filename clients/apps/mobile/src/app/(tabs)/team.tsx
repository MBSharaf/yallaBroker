import { useQuery } from '@tanstack/react-query';
import { formatAgo, MembershipStatus, team, type Invitation } from '@yallabroker/core';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import UserPlus from 'lucide-react-native/icons/user-plus';
import { Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function TeamScreen() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, loading } = usePermissions();
  const allowed = can('team.view');
  const members = useQuery({ queryKey: ['team', 'members'], queryFn: () => team.members(), enabled: allowed });
  const invitations = useQuery({ queryKey: ['team', 'invitations'], queryFn: team.invitations, enabled: allowed });

  return (
    <Screen tab="more"
      title={t.team}
      onRefresh={() => Promise.all([members.refetch(), invitations.refetch()])}
      refreshing={members.isRefetching}
      action={can('team.invite') && <Button small icon={UserPlus} label={t.invite} onPress={() => router.push('/invite')} />}
    >
      {!loading && !allowed && (
        <Notice tone="gold">{locale === 'ar' ? 'ليست لديك صلاحية لعرض الفريق.' : 'You do not have access to the team.'}</Notice>
      )}
      {allowed && (
        <QueryView query={members}>
          {(items) =>
            items.map((member) => (
              <Pressable
                key={member.membershipId}
                accessibilityRole="button"
                accessibilityLabel={`${t.manage}: ${member.fullName}`}
                onPress={() => router.push(`/member/${member.membershipId}`)}
              >
                <Card>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Txt bold>{member.fullName}</Txt>
                      <Txt look="small" color={colors.slate600}>
                        {member.roles.map((role) => roleName(role.name, locale)).join(' · ')}
                      </Txt>
                    </View>
                    <Pill
                      tone={member.status === MembershipStatus.Active ? 'success' : 'neutral'}
                      label={member.status === MembershipStatus.Active ? t.active : t.deactivated}
                    />
                  </View>
                </Card>
              </Pressable>
            ))
          }
        </QueryView>
      )}
      {invitations.data && invitations.data.length > 0 && (
        <>
          <Txt look="heading">{t.tabs.invitations}</Txt>
          {invitations.data.map((invitation) => (
            <InvitationCard key={invitation.id} invitation={invitation} canManage={can('team.invite')} />
          ))}
        </>
      )}
    </Screen>
  );
}

function InvitationCard({ invitation, canManage }: { invitation: Invitation; canManage: boolean }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const resend = useAction(() => team.resendInvitation(invitation.id), { refresh: [['team']] });
  const cancel = useAction(() => team.cancelInvitation(invitation.id), { refresh: [['team']] });
  const error = resend.error ?? cancel.error;
  return (
    <Card>
      <Txt bold>{invitation.fullName}</Txt>
      <Txt look="small" color={colors.slate600}>
        {roleName(invitation.roleName, locale)} · {t.expires} {formatAgo(invitation.expiresAtUtc, locale)}
      </Txt>
      {error && <Notice tone="danger">{error}</Notice>}
      {canManage && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button small variant="glass" label={t.resend} busy={resend.busy} onPress={() => resend.run()} />
          <Button small variant="danger" label={t.cancelInvite} busy={cancel.busy} onPress={() => cancel.run()} />
        </View>
      )}
    </Card>
  );
}
