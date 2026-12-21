import { useQuery, useQueryClient } from '@tanstack/react-query';
import { brokerageApi, type BrokerageProfile } from '@yallabroker/core';
import { brokerageCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function BrokerageProfileScreen() {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].profile;
  const queryClient = useQueryClient();
  const profile = useQuery({
    queryKey: ['brokerage', 'profile'],
    queryFn: () => brokerageApi.profile(),
  });

  return (
    <Screen
      title={t.title}
      subtitle={t.subtitle}
      action={<LocaleButton />}
      onRefresh={() => queryClient.invalidateQueries({ queryKey: ['brokerage', 'profile'] })}
      refreshing={profile.isRefetching}
    >
      <QueryView query={profile}>
        {(data) => <BrokerageProfileMobileForm profile={data} />}
      </QueryView>
      <Button variant="glass" label={locale === 'ar' ? 'رجوع' : 'Back'} onPress={() => router.back()} />
    </Screen>
  );
}

function BrokerageProfileMobileForm({ profile }: { profile: BrokerageProfile }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].profile;
  const queryClient = useQueryClient();
  const [about, setAbout] = useState(profile.about ?? '');
  const [specialization, setSpecialization] = useState(profile.specialization ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [website, setWebsite] = useState(profile.website ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [email, setEmail] = useState(profile.email ?? '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const onSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await brokerageApi.updateProfile({
        about: about.trim() || null,
        specialization: specialization.trim() || null,
        city: city.trim() || null,
        website: website.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['brokerage'] });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Card>
        <Pill tone={profile.isPlatformVip ? 'gold' : 'success'} label={profile.isPlatformVip ? t.vipActive : t.vipStandard} />
        <Txt look="heading">{profile.companyName}</Txt>
        <Txt look="small" color={colors.slate600}>{profile.legalName} · {profile.countryCode}</Txt>
        {profile.goeicRegistryNo && <Txt look="small" code color={colors.emeraldDeep}>{t.goeic}: {profile.goeicRegistryNo}</Txt>}
        <Txt look="small" color={colors.slate500}>{t.vipManagedNote}</Txt>
      </Card>

      <Card>
        <Field label={t.fields.about} value={about} onChangeText={setAbout} />
        <Field label={t.fields.specialization} value={specialization} onChangeText={setSpecialization} />
        <Field label={t.fields.city} value={city} onChangeText={setCity} />
        <Field label={t.fields.website} value={website} onChangeText={setWebsite} />
        <Field label={t.fields.phone} value={phone} onChangeText={setPhone} />
        <Field label={t.fields.email} value={email} onChangeText={setEmail} />
        {savedNotice && <Txt bold color={colors.emeraldDeep}>{t.savedToast}</Txt>}
        <Button label={saving ? t.saving : t.save} disabled={saving} onPress={() => void onSave()} />
      </Card>
    </>
  );
}
