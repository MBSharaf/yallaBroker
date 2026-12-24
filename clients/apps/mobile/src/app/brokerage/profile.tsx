import { useQuery, useQueryClient } from '@tanstack/react-query';
import { brokerageApi, type BrokerageProfile } from '@yallabroker/core';
import { brokerageCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { textOrNull } from '../../developer/InputForm';
import { useLocale } from '../../session/locale';
import { useAction } from '../../session/useAction';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Notice, Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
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
      onRefresh={() => queryClient.invalidateQueries({ queryKey: ['brokerage', 'profile'] })}
      refreshing={profile.isRefetching}
    >
      <QueryView query={profile}>
        {(data) => <BrokerageProfileMobileForm profile={data} />}
      </QueryView>
    </Screen>
  );
}

function BrokerageProfileMobileForm({ profile }: { profile: BrokerageProfile }) {
  const { locale } = useLocale();
  const t = brokerageCopy[locale].profile;
  const [about, setAbout] = useState(profile.about ?? '');
  const [specialization, setSpecialization] = useState(profile.specialization ?? '');
  const [city, setCity] = useState(profile.city ?? '');
  const [website, setWebsite] = useState(profile.website ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [email, setEmail] = useState(profile.email ?? '');
  const [saved, setSaved] = useState(false);
  const save = useAction(() => brokerageApi.updateProfile({ about: textOrNull(about), specialization: textOrNull(specialization), city: textOrNull(city), website: textOrNull(website), phone: textOrNull(phone), email: textOrNull(email) }), {
    refresh: [['brokerage']],
    onDone: () => setSaved(true),
  });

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
        <Field label={t.fields.about} value={about} onChangeText={setAbout} multiline />
        <Field label={t.fields.specialization} value={specialization} onChangeText={setSpecialization} />
        <Field label={t.fields.city} value={city} onChangeText={setCity} />
        <Field code keyboardType="url" label={t.fields.website} value={website} onChangeText={setWebsite} />
        <Field code keyboardType="phone-pad" label={t.fields.phone} value={phone} onChangeText={setPhone} />
        <Field code keyboardType="email-address" label={t.fields.email} value={email} onChangeText={setEmail} />
        {save.error && <Notice tone="danger">{save.error}</Notice>}
        {saved && !save.error && <Notice tone="success">{t.savedToast}</Notice>}
        <Button label={t.save} busy={save.busy} onPress={() => save.run()} />
      </Card>
    </>
  );
}
