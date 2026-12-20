import { useQuery } from '@tanstack/react-query';
import { MembershipStatus, team, type MemberDetail, type PermissionItem } from '@yallabroker/core';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { usePermissions } from '../../session/permissions';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const member = useQuery({ queryKey: ['team', 'member', id], queryFn: () => team.member(id) });
  return (
    <Screen title={member.data?.fullName ?? ''} subtitle={member.data?.jobTitle} onRefresh={member.refetch} refreshing={member.isRefetching}>
      <QueryView query={member}>{(data) => <Member member={data} />}</QueryView>
      <Button variant="glass" label={t.close} onPress={() => router.back()} />
    </Screen>
  );
}

function Member({ member }: { member: MemberDetail }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const active = member.status === MembershipStatus.Active;
  const mayTouch = !member.isCompanyOwner || isOwner;
  const act = useAction((action: () => Promise<void>) => action(), { refresh: [['team']] });

  const confirm = (title: string, text: string, action: () => Promise<void>) =>
    Alert.alert(title, text, [
      { text: t.cancel, style: 'cancel' },
      { text: title, style: 'destructive', onPress: () => act.run(action) },
    ]);

  return (
    <>
      <Card>
        <Txt code look="small" color={colors.slate600}>{member.email}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {member.roles.map((role) => <Pill key={role.id} tone="success" label={roleName(role.name, locale)} />)}
          {!active && <Pill label={t.deactivated} />}
        </View>
        <Txt look="small">{t.scope}: {t.scopes[member.dataScope]}</Txt>
        {act.error && <Notice tone="danger">{act.error}</Notice>}
        {mayTouch && can('team.deactivate') && (
          <Button
            variant={active ? 'danger' : 'primary'}
            busy={act.busy}
            label={active ? t.member.deactivate : t.member.reactivate}
            onPress={() =>
              active
                ? confirm(t.member.deactivate, t.member.deactivateText, () => team.deactivate(member.membershipId))
                : act.run(() => team.reactivate(member.membershipId))
            }
          />
        )}
      </Card>
      {can('roles.assign_permissions') && <Permissions member={member} />}
    </>
  );
}

/** The permission builder as an accordion, one module open at a time. */
function Permissions({ member }: { member: MemberDetail }) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const catalog = useQuery({ queryKey: ['permission-catalog'], queryFn: team.catalog, staleTime: Infinity });
  const [open, setOpen] = useState<string>();
  const editable = !member.isCompanyOwner || isOwner;
  const save = useAction(
    ({ key, isGranted }: { key: string; isGranted: boolean }) =>
      team.setOverrides(member.membershipId, [
        ...member.permissionOverrides.filter((item) => item.permissionKey !== key),
        { permissionKey: key, isGranted },
      ]),
    { refresh: [['team'], ['my-permissions']] },
  );

  return (
    <>
      <Txt look="heading">{t.member.permissions}</Txt>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <QueryView query={catalog}>
        {(items) =>
          [...new Set(items.map((item) => item.module))].map((module) => (
            <Card key={module}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open === module }}
                onPress={() => setOpen(open === module ? undefined : module)}
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <Txt bold>{t.modules[module] ?? module}</Txt>
                {open === module ? <ChevronUp color={colors.slate600} /> : <ChevronDown color={colors.slate600} />}
              </Pressable>
              {open === module &&
                items
                  .filter((item) => item.module === module)
                  .map((item) => (
                    <PermissionRow
                      key={item.key}
                      item={item}
                      granted={member.effectivePermissions.includes(item.key)}
                      disabled={!editable || !can(item.key) || save.busy}
                      onToggle={(isGranted) => save.run({ key: item.key, isGranted })}
                    />
                  ))}
            </Card>
          ))
        }
      </QueryView>
    </>
  );
}

interface PermissionRowProps {
  item: PermissionItem;
  granted: boolean;
  disabled: boolean;
  onToggle: (granted: boolean) => void;
}

function PermissionRow({ item, granted, disabled, onToggle }: PermissionRowProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const name = locale === 'ar' ? item.displayNameAr : item.displayNameEn;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Txt look="small">{name}</Txt></View>
      <Button
        small
        variant={granted ? 'primary' : 'glass'}
        label={granted ? t.member.allow : t.member.deny}
        accessibilityLabel={`${name}: ${granted ? t.member.allow : t.member.deny}`}
        disabled={disabled}
        onPress={() => onToggle(!granted)}
      />
    </View>
  );
}
