import { formatMoney, SavedTargetKind, type MarketplaceProjectCard } from '@yallabroker/core';
import { catalogCopy, marketCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLocale } from '../session/locale';
import { Card } from '../ui/Card';
import { Line } from '../ui/Facts';
import { Photo } from '../ui/Photo';
import { Pill } from '../ui/Pill';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';
import { HeartButton } from './HeartButton';
import { UpdatedNote } from './UpdatedNote';
import { VisibilityPills } from './VisibilityPills';

interface ProjectCardProps {
  project: MarketplaceProjectCard;
  isSaved: boolean;
}

/** A project in the market. The whole card opens it. */
export function ProjectCard({ project, isSaved }: ProjectCardProps) {
  const { locale } = useLocale();
  const t = marketCopy[locale];
  const cat = catalogCopy[locale];
  return (
    <Card style={{ padding: 12 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${marketplaceCopy[locale].actions.viewProject}: ${project.name}`} onPress={() => router.push(`/marketplace/project/${project.id}`)} style={({ pressed }) => ({ gap: 10, opacity: pressed ? 0.8 : 1 })}>
        <Photo url={project.coverImageUrl} label={project.name} />
        <View style={{ position: 'absolute', top: 10, start: 10, end: 62, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pill tone="success" label={cat.projectTypes[project.type] ?? ''} />
          <VisibilityPills item={project} />
          {project.activeOfferCount > 0 && <Pill tone="lime" label={marketplaceCopy[locale].offersCount(project.activeOfferCount)} />}
        </View>
        <View style={{ gap: 4, paddingHorizontal: 4, paddingBottom: 4 }}>
          <Txt look="heading">{project.name}</Txt>
          <Txt look="small" color={colors.slate600}>{[project.developerName, project.district, project.city].filter(Boolean).join(locale === 'ar' ? '، ' : ', ')}</Txt>
          <Line label={t.available}>{project.availableUnitsCount === null ? t.noNumber : t.found(project.availableUnitsCount)}</Line>
          <Line label={t.from}>{project.fromPrice === null ? cat.noPrice : formatMoney(project.fromPrice, locale, true)}</Line>
          <Line label={t.payment}>{t.terms(project.downPaymentPercent ?? null, project.installmentYears ?? null)}</Line>
          <UpdatedNote at={project.updatedAtUtc} />
        </View>
      </Pressable>
      <View pointerEvents="box-none" style={{ position: 'absolute', top: 12, left: 12, right: 12 }}>
        <HeartButton kind={SavedTargetKind.Project} id={project.id} name={project.name} isSaved={isSaved} />
      </View>
    </Card>
  );
}
