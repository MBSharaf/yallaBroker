import { useQuery } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';

export default function ProfileScreen() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const profile = useQuery({ queryKey: [...DEVELOPER_KEY, 'profile'], queryFn: catalog.profile });
  return (
    <Screen title={t.profile.title} subtitle={profile.data?.companyName}>
      <QueryView query={profile}>
        {(data) => (
          <ProfileForm
            key={`${data.companyName}-${data.about ?? ''}-${data.website ?? ''}`}
            about={data.about ?? ''}
            website={data.website ?? ''}
            phone={data.phone ?? ''}
            email={data.email ?? ''}
          />
        )}
      </QueryView>
      <Button variant="glass" label={t.close} onPress={() => router.back()} />
    </Screen>
  );
}

function ProfileForm(initial: { about: string; website: string; phone: string; email: string }) {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const canEdit = usePermissions().can('company.profile.edit');
  const [about, setAbout] = useState(initial.about);
  const [website, setWebsite] = useState(initial.website);
  const [phone, setPhone] = useState(initial.phone);
  const [email, setEmail] = useState(initial.email);
  const save = useAction(
    () =>
      catalog.saveProfile({
        about: about.trim() || null,
        website: website.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
      }),
    { refresh: [DEVELOPER_KEY] },
  );

  return (
    <Card>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <Field label={t.profile.about} value={about} onChangeText={setAbout} editable={canEdit} multiline />
      <Field code label={t.profile.website} value={website} onChangeText={setWebsite} editable={canEdit} />
      <Field code label={t.profile.phone} value={phone} onChangeText={setPhone} editable={canEdit} />
      <Field code label={t.profile.email} value={email} onChangeText={setEmail} editable={canEdit} />
      {canEdit && <Button label={t.save} busy={save.busy} onPress={() => save.run()} />}
    </Card>
  );
}
