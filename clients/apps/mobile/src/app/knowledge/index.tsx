import { useQuery } from '@tanstack/react-query';
import {
  CompanyType,
  knowledgeApi,
  KnowledgeVisibilityMode,
  type KnowledgeCategoryValue,
} from '@yallabroker/core';
import { knowledgeCopy } from '@yallabroker/core/copy';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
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

export default function MobileKnowledgeScreen() {
  const { locale } = useLocale();
  const t = knowledgeCopy[locale].knowledge;
  const user = useCurrentUser();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<KnowledgeCategoryValue | undefined>(undefined);

  const listQuery = useQuery({
    queryKey: ['mobile', 'knowledge', isDeveloper, search, category],
    queryFn: () =>
      isDeveloper
        ? knowledgeApi.listDeveloperDocuments({ search: search.trim() || undefined, category, pageSize: 30 })
        : knowledgeApi.listLibrary({ search: search.trim() || undefined, category, pageSize: 30 }),
    enabled: Boolean(user.data),
  });

  return (
    <Screen
      title={t.title}
      subtitle={isDeveloper ? t.subtitleDev : t.subtitleBrok}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
      onRefresh={async () => {
        await listQuery.refetch();
      }}
    >
      <Card style={{ gap: 10 }}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t.searchPlaceholder}
          placeholderTextColor={colors.slate500}
          style={{
            borderWidth: 1,
            borderColor: colors.glassBorder,
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 10,
            color: colors.slate900,
          }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Button
            small
            variant={category === undefined ? 'primary' : 'glass'}
            label={t.allCategories}
            onPress={() => setCategory(undefined)}
          />
          {([2, 3, 4, 6] as KnowledgeCategoryValue[]).map((cat) => (
            <Button
              key={cat}
              small
              variant={category === cat ? 'primary' : 'glass'}
              label={t.categories[cat] ?? ''}
              onPress={() => setCategory(cat)}
            />
          ))}
        </View>
      </Card>

      <QueryView query={listQuery}>
        {(page) =>
          page.items.length === 0 ? (
            <Card>
              <Txt color={colors.slate500}>{isDeveloper ? t.emptyDev : t.emptyBrok}</Txt>
            </Card>
          ) : (
            <View style={{ gap: 10 }}>
              {page.items.map((doc) => (
                <Card key={doc.id} style={{ gap: 6 }}>
                  <Pressable
                    onPress={() => router.push(`/knowledge/${doc.id}` as never)}
                    style={{ gap: 6 }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <Pill tone="neutral" label={t.categories[doc.category] ?? ''} />
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pill
                          tone={visTone(doc.visibilityMode)}
                          label={t.visibilities[doc.visibilityMode] ?? ''}
                        />
                        {doc.isAiSourceEnabled && <Pill tone="success" label={t.aiSourceOn} />}
                      </View>
                    </View>
                    <Txt bold>{doc.title}</Txt>
                    <Txt look="small" color={colors.slate500}>
                      {doc.developerName} · {doc.projectName ?? t.projectScopeAll}
                      {doc.currentVersionNumber > 0
                        ? ` · ${t.versionLabel(doc.currentVersionNumber)}`
                        : ''}
                    </Txt>
                  </Pressable>
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
