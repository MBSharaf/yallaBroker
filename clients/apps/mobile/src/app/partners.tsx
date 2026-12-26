import { useQuery } from '@tanstack/react-query';
import { catalog } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { useState } from 'react';
import { View } from 'react-native';
import { UpgradeCard } from '../billing/PlanGate';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field } from '../ui/Field';
import { Notice, Pill } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function PartnersScreen() {
  const { locale } = useLocale();
  const t = catalogCopy[locale].partners;
  const partners = useQuery({ queryKey: [...DEVELOPER_KEY, 'partners'], queryFn: catalog.partners });
  const closed = usePermissions().locked('vip_partners');
  const [name, setName] = useState('');
  const results = useQuery({ queryKey: [...DEVELOPER_KEY, 'brokerages', name], queryFn: () => catalog.searchBrokerages(name), enabled: name.length > 1 });
  const add = useAction(catalog.addPartner, { refresh: [DEVELOPER_KEY] });
  const remove = useAction(catalog.removePartner, { refresh: [DEVELOPER_KEY] });
  const error = add.error ?? remove.error;
  const isPartner = (id: string) => partners.data?.some((partner) => partner.brokerageId === id) ?? false;
  return (
    <Screen title={t.title} subtitle={t.text}>
      {error && <Notice tone="danger">{error}</Notice>}
      {closed && <UpgradeCard feature="vip_partners" />}
      <Card>
        <QueryView query={partners}>
          {(items) => (items.length === 0 ? <Txt color={colors.slate600}>{t.none}</Txt> : items.map((partner) => (
            <Row key={partner.brokerageId} name={partner.name} vip={partner.isPlatformVip} action={t.remove} busy={remove.busy} onPress={() => remove.run(partner.brokerageId)} />
          )))}
        </QueryView>
      </Card>
      {!closed && <Card>
        <Field label={t.search} hint={t.searchHint} returnKeyType="search" onSubmitEditing={(event) => setName(event.nativeEvent.text.trim())} />
        {results.data?.length === 0 && <Txt color={colors.slate600}>{t.noResults}</Txt>}
        {results.data?.filter((company) => !isPartner(company.id)).map((company) => (
          <Row key={company.id} name={company.name} vip={company.isPlatformVip} action={t.add} busy={add.busy} onPress={() => add.run(company.id)} />
        ))}
      </Card>}
    </Screen>
  );
}

interface RowProps {
  name: string;
  vip: boolean;
  action: string;
  busy: boolean;
  onPress: () => void;
}

function Row({ name, vip, action, busy, onPress }: RowProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1 }}><Txt bold>{name}</Txt></View>
      {vip && <Pill tone="gold" label="VIP" />}
      <Button small variant="glass" label={action} accessibilityLabel={`${action}: ${name}`} disabled={busy} onPress={onPress} />
    </View>
  );
}
