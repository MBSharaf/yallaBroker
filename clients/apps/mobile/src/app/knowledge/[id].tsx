import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CompanyType,
  formatDate,
  knowledgeApi,
  KnowledgeVisibilityMode,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { Linking, Share, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

function visTone(mode: number) {
  if (mode === KnowledgeVisibilityMode.InternalOnly) return 'danger' as const;
  if (mode === KnowledgeVisibilityMode.PublicApprovedBrokerages) return 'success' as const;
  return 'gold' as const;
}

export default function MobileKnowledgeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].knowledge;
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const detailQuery = useQuery({
    queryKey: ['mobile', 'knowledge', 'detail', id, isDeveloper],
    queryFn: () =>
      isDeveloper
        ? knowledgeApi.getDeveloperDocument(id ?? '')
        : knowledgeApi.getLibraryDocument(id ?? ''),
    enabled: Boolean(id && user.data),
  });

  const toggleAiMutation = useMutation({
    mutationFn: (enabled: boolean) => knowledgeApi.toggleAiSource(id ?? '', enabled),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mobile', 'knowledge'] });
    },
  });

  const downloadMutation = useMutation({
    mutationFn: () => knowledgeApi.getDownloadUrl(id ?? ''),
    onSuccess: (res) => {
      void Linking.openURL(res.downloadUrl);
    },
  });

  async function handleShare(title: string, devName: string, projectName: string | null, answer: string | null) {
    const message = `${title} — ${devName}${projectName ? ` (${projectName})` : ''}${
      answer ? `\n\n${answer}` : ''
    }`;
    await Share.share({ title, message });
  }

  return (
    <Screen
      title={detailQuery.data?.summary.title ?? t.title}
      subtitle={detailQuery.data?.summary.developerName}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
      onRefresh={async () => {
        await detailQuery.refetch();
      }}
    >
      <QueryView query={detailQuery}>
        {(detail) => (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pill tone="neutral" label={t.categories[detail.summary.category] ?? ''} />
                <Pill
                  tone={visTone(detail.summary.visibilityMode)}
                  label={t.visibilities[detail.summary.visibilityMode] ?? ''}
                />
                <Pill
                  tone={detail.summary.isAiSourceEnabled ? 'success' : 'neutral'}
                  label={detail.summary.isAiSourceEnabled ? t.aiSourceOn : t.aiSourceOff}
                />
              </View>

              {detail.summary.description && <Txt>{detail.summary.description}</Txt>}

              {detail.summary.faqQuestion && (
                <View style={{ gap: 4 }}>
                  <Txt look="small" bold color={colors.emeraldDeep}>
                    {t.faqQuestionLabel}
                  </Txt>
                  <Txt bold>{detail.summary.faqQuestion}</Txt>
                </View>
              )}

              {detail.faqAnswer && (
                <View style={{ gap: 4 }}>
                  <Txt look="small" bold color={colors.emeraldDeep}>
                    {t.faqAnswerLabel}
                  </Txt>
                  <Txt>{detail.faqAnswer}</Txt>
                </View>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                {detail.summary.hasVerifiedFile && (
                  <Button
                    small
                    label={t.downloadFile}
                    busy={downloadMutation.isPending}
                    onPress={() => downloadMutation.mutate()}
                  />
                )}
                <Button
                  small
                  variant="glass"
                  label={t.shareFile}
                  onPress={() =>
                    void handleShare(
                      detail.summary.title,
                      detail.summary.developerName,
                      detail.summary.projectName,
                      detail.faqAnswer,
                    )
                  }
                />
                {isDeveloper && (
                  <Button
                    small
                    variant="glass"
                    label={detail.summary.isAiSourceEnabled ? t.toggleAiOff : t.toggleAiOn}
                    busy={toggleAiMutation.isPending}
                    onPress={() => toggleAiMutation.mutate(!detail.summary.isAiSourceEnabled)}
                  />
                )}
              </View>
            </Card>

            <Card style={{ gap: 8 }}>
              <Txt bold>
                {t.versionsTitle} ({detail.versions.length})
              </Txt>
              {detail.versions.length === 0 ? (
                <Txt look="small" color={colors.slate500}>
                  {t.noVersions}
                </Txt>
              ) : (
                detail.versions.map((ver) => (
                  <View
                    key={ver.id}
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: colors.glassBorder,
                      paddingTop: 8,
                      gap: 2,
                    }}
                  >
                    <Txt bold>
                      {t.versionLabel(ver.versionNumber)} · {ver.changeNote}
                    </Txt>
                    <Txt look="small" color={colors.slate500}>
                      {ver.uploadedByDisplayName} · {formatDate(ver.publishedAtUtc, locale)}
                    </Txt>
                  </View>
                ))
              )}
            </Card>
          </View>
        )}
      </QueryView>
    </Screen>
  );
}
