import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatCurrency, marketplace, SavedTargetKind } from '@yallabroker/core';
import { marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { Share, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { LocaleButton, QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function SavedTabScreen() {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: ['marketplace', 'saved'], queryFn: () => marketplace.saved() });

  const remove = async (kind: 1 | 2, id: string) => {
    await marketplace.unsave(kind, id);
    await queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  };

  const shareUnit = async (unitId: string) => {
    const card = await marketplace.shareCard(unitId);
    await Share.share({ message: locale === 'ar' ? card.shareTextAr : card.shareTextEn });
  };

  return (
    <Screen
      title={locale === 'ar' ? 'المحفوظات' : 'Saved'}
      subtitle={locale === 'ar' ? 'المشروعات والوحدات المفضلة' : 'Your saved projects & units'}
      action={<LocaleButton />}
      onRefresh={() => saved.refetch()}
      refreshing={saved.isRefetching}
    >
      <QueryView query={saved}>
        {(data) => (
          <>
            <Txt look="heading">{t.sections.savedProjects}</Txt>
            {data.projects.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.savedProjects}</Txt></Card>
            ) : (
              data.projects.map((project) => (
                <Card key={project.id}>
                  <Txt look="heading">{project.name}</Txt>
                  <Txt look="small" color={colors.slate600}>{project.developerName} · {project.district}</Txt>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button small label={t.actions.viewProject} onPress={() => router.push(`/marketplace/project/${project.id}`)} />
                    <Button small variant="glass" label={t.actions.unsave} onPress={() => void remove(SavedTargetKind.Project, project.id)} />
                  </View>
                </Card>
              ))
            )}

            <Txt look="heading">{t.sections.savedUnits}</Txt>
            {data.units.length === 0 ? (
              <Card><Txt color={colors.slate600}>{t.empty.savedUnits}</Txt></Card>
            ) : (
              data.units.map((unit) => (
                <Card key={unit.id}>
                  <Txt look="heading" code>{unit.code}</Txt>
                  <Txt bold color={colors.emeraldDeep}>{formatCurrency(unit.price, unit.currencyCode, locale)}</Txt>
                  <Txt look="small" color={colors.slate600}>{unit.projectName} · {t.areaSqm(unit.areaSqm)}</Txt>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Button small variant="glass" label={t.actions.shareClientCard} onPress={() => void shareUnit(unit.id)} />
                    <Button small variant="glass" label={t.actions.unsave} onPress={() => void remove(SavedTargetKind.Unit, unit.id)} />
                  </View>
                </Card>
              ))
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
