import { useQuery } from '@tanstack/react-query';
import { DataScope, team } from '@yallabroker/core';
import { roleName, teamCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { Txt } from '../ui/Txt';

/** Starts with the narrowest view of records. It can be widened later from the web. */
export default function InviteScreen() {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const { can, isOwner } = usePermissions();
  const roles = useQuery({ queryKey: ['team', 'roles'], queryFn: team.roles });
  const [form, setForm] = useState({ fullName: '', email: '', jobTitle: '' });
  const [roleId, setRoleId] = useState<string>();
  const set = (name: keyof typeof form) => (text: string) => setForm((current) => ({ ...current, [name]: text }));

  const invite = useAction(
    () =>
      team.invite({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        jobTitle: form.jobTitle.trim(),
        roleId: roleId ?? '',
        teamId: null,
        dataScope: DataScope.Own,
      }),
    { refresh: [['team']], onDone: () => router.back() },
  );
  const complete = Object.values(form).every((value) => value.trim()) && roleId !== undefined;

  return (
    <Screen title={t.inviteTitle} subtitle={t.inviteText}>
      <Card>
        {invite.error && <Notice tone="danger">{invite.error}</Notice>}
        <Field label={t.name} value={form.fullName} onChangeText={set('fullName')} />
        <Field code label={t.email} value={form.email} onChangeText={set('email')} keyboardType="email-address" />
        <Field label={t.jobTitle} value={form.jobTitle} onChangeText={set('jobTitle')} />
        <Txt look="small" bold>{t.role}</Txt>
        <QueryView query={roles}>
          {(items) => (
            <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {items
                .filter((role) => (!role.isOwnerRole || isOwner) && role.permissions.every(can))
                .map((role) => (
                  <Button key={role.id} small variant={role.id === roleId ? 'primary' : 'glass'} label={roleName(role.name, locale)} onPress={() => setRoleId(role.id)} />
                ))}
            </View>
          )}
        </QueryView>
      </Card>
      <Button label={t.sendInvite} busy={invite.busy} disabled={!complete} onPress={() => invite.run()} />
      <Button variant="glass" label={t.cancel} onPress={() => router.back()} />
    </Screen>
  );
}
