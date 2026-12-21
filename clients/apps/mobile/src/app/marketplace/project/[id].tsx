import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, marketplace, SavedTargetKind } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { Share, View } from 'react-native';
import { useLocale } from '../../../session/locale';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Notice, Pill } from '../../../ui/Pill';
import { LocaleButton, QueryView, Screen } from '../../../ui/Screen';
import { colors } from '../../../ui/theme';
import { Txt } from '../../../ui/Txt';

export default function MarketplaceProjectDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const queryClient = useQueryClient();

  const detail = useQuery({ queryKey: ['marketplace', 'project', id], queryFn: () => marketplace.project(id) });
  const saved = useQuery({ queryKey: ['marketplace', 'saved'], queryFn: () => marketplace.saved() });
  const isSaved = (saved.data?.projects ?? []).some((p) => p.id === id);

  const toggleSave = async () => {
    if (isSaved) await marketplace.unsave(SavedTargetKind.Project, id);
    else await marketplace.save(SavedTargetKind.Project, id);
    await queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  };

  const shareUnit = async (unitId: string) => {
    const card = await marketplace.shareCard(unitId);
    await Share.share({ message: locale === 'ar' ? card.shareTextAr : card.shareTextEn });
  };

  return (
    <Screen
      title={detail.data?.summary.name ?? t.tabs.projects}
      subtitle={detail.data ? `${detail.data.summary.developerName} · ${detail.data.summary.district}` : undefined}
      action={<LocaleButton />}
      onRefresh={() => detail.refetch()}
      refreshing={detail.isRefetching}
    >
      <QueryView query={detail}>
        {(data) => (
          <>
            <Card>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pill label={cat.projectTypes[data.summary.type] ?? ''} />
                {data.summary.isPrivateVipAccess && <Pill tone="gold" label={t.privatePartnerBadge} />}
                {data.summary.isEarlyAccessActive && <Pill tone="gold" label={t.earlyAccessBadge} />}
                {data.summary.isSummaryOnly && <Pill label={t.summaryOnlyBadge} />}
              </View>
              {data.description && <Txt color={colors.slate600}>{data.description}</Txt>}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button small variant={isSaved ? 'primary' : 'glass'} label={isSaved ? t.actions.saved : t.actions.save} onPress={() => void toggleSave()} />
                <Button small variant="glass" label={t.actions.viewDeveloper} onPress={() => router.push(`/marketplace/developer/${data.summary.developerId}`)} />
              </View>
            </Card>

            {data.summaryOnlyModels.length > 0 && (
              <>
                <Txt look="heading">{t.sections.summaryModels}</Txt>
                <Notice tone="neutral">{t.sections.summaryNote}</Notice>
                {data.summaryOnlyModels.map((model) => (
                  <Card key={`${model.unitType}-${model.bedrooms ?? 'na'}-${model.currencyCode}`}>
                    <Pill label={cat.unitTypes[model.unitType] ?? ''} />
                    <Txt bold color={colors.emeraldDeep}>
                      {t.fromPrice} {formatCurrency(model.fromPrice, model.currencyCode, locale)}
                    </Txt>
                    <Txt look="small" color={colors.slate600}>
                      {t.areaSqm(model.minAreaSqm)}
                      {model.bedrooms !== null ? ` · ${t.rooms(model.bedrooms)}` : ''}
                    </Txt>
                  </Card>
                ))}
              </>
            )}

            {!data.summary.isSummaryOnly && (
              <>
                <Txt look="heading">{t.sections.units}</Txt>
                {data.units.length === 0 ? (
                  <Card><Txt color={colors.slate600}>{t.empty.units}</Txt></Card>
                ) : (
                  data.units.map((unit) => (
                    <Card key={unit.id}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Txt look="heading" code>{unit.code}</Txt>
                        <Txt bold color={colors.emeraldDeep}>{formatCurrency(unit.price, unit.currencyCode, locale)}</Txt>
                      </View>
                      <Txt look="small" color={colors.slate600}>
                        {t.areaSqm(unit.areaSqm)}
                        {unit.bedrooms !== null ? ` · ${t.rooms(unit.bedrooms)}` : ''}
                      </Txt>
                      <Button small variant="glass" label={t.actions.shareClientCard} onPress={() => void shareUnit(unit.id)} />
                    </Card>
                  ))
                )}
              </>
            )}
          </>
        )}
      </QueryView>
      <Button variant="glass" label={t.actions.backToMarketplace} onPress={() => router.back()} />
    </Screen>
  );
}
