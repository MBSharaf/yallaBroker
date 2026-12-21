import { useQuery } from '@tanstack/react-query';
import { catalog, formatMoney } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Choices } from '../ui/Choices';
import { Field } from '../ui/Field';
import { Notice, Pill } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

export default function OffersScreen() {
  const { locale } = useLocale();
  const t = catalogCopy[locale];
  const { can } = usePermissions();
  const offers = useQuery({ queryKey: [...DEVELOPER_KEY, 'offers'], queryFn: () => catalog.offers() });
  const projects = useQuery({ queryKey: [...DEVELOPER_KEY, 'projects'], queryFn: catalog.projects }).data ?? [];
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [percent, setPercent] = useState('');
  const selectedProject = projectId || projects[0]?.id || '';
  const create = useAction(
    () =>
      catalog.createOffer({
        projectId: selectedProject,
        title: title.trim(),
        discountPercent: percent ? Number(percent) : null,
        startsAtUtc: new Date().toISOString(),
      }),
    { refresh: [DEVELOPER_KEY], onDone: () => { setTitle(''); setPercent(''); } },
  );
  const stop = useAction((id: string) => catalog.stopOffer(id), { refresh: [DEVELOPER_KEY] });

  return (
    <Screen title={t.offers.title} onRefresh={offers.refetch} refreshing={offers.isRefetching}>
      {can('units.offers.manage') && projects.length > 0 && (
        <Card>
          <Txt look="heading">{t.offers.newOffer}</Txt>
          {create.error && <Notice tone="danger">{create.error}</Notice>}
          <Choices
            label={t.project}
            value={selectedProject}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
            onChange={setProjectId}
          />
          <Field label={t.offers.fieldTitle} value={title} onChangeText={setTitle} />
          <Field code label={t.offers.discountPercent} value={percent} onChangeText={setPercent} keyboardType="decimal-pad" />
          <Button label={t.save} busy={create.busy} disabled={!selectedProject || !title.trim()} onPress={() => create.run()} />
        </Card>
      )}
      <QueryView query={offers}>
        {(items) =>
          items.length === 0 ? (
            <Txt color={colors.slate600}>{t.offers.none}</Txt>
          ) : (
            items.map((offer) => (
              <Card key={offer.id}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pill tone={offer.isActive ? 'success' : 'neutral'} label={offer.isActive ? t.offers.active : t.offers.stopped} />
                  {offer.discountPercent !== null && <Pill tone="gold" label={`-${offer.discountPercent}%`} />}
                  {offer.offerPrice !== null && <Pill tone="gold" label={formatMoney(offer.offerPrice, locale, true)} />}
                </View>
                <Txt bold>{offer.title}</Txt>
                <Txt look="small" color={colors.slate600}>{offer.projectName} · {offer.unitCode ?? t.offers.projectWide}</Txt>
                {can('units.offers.manage') && offer.isActive && (
                  <Button small variant="glass" label={t.offers.stop} busy={stop.busy} onPress={() => stop.run(offer.id)} />
                )}
              </Card>
            ))
          )
        }
      </QueryView>
      <Button variant="glass" label={t.close} onPress={() => router.back()} />
    </Screen>
  );
}
