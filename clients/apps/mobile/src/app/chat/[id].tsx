import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  chatApi,
  ChatMessageType,
  ChatSenderType,
  CompanyType,
  ConversationState,
  errorMessage,
  formatDate,
  formatMoney,
  type ChatAttachment,
} from '@yallabroker/core';
import { chatCopy, systemNoticeText } from '@yallabroker/core/copy';
import * as DocumentPicker from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, TextInput, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { useCurrentUser } from '../../session/session';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Pill } from '../../ui/Pill';
import { QueryView, Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function MobileChatConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = id ?? '';
  const { locale } = useLocale();
  const t = chatCopy(locale);
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;

  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['mobile', 'chat', 'detail', conversationId],
    queryFn: () => chatApi.getConversation(conversationId),
    enabled: conversationId.length > 0,
  });

  const messagesQuery = useQuery({
    queryKey: ['mobile', 'chat', 'messages', conversationId],
    queryFn: () => chatApi.listMessages(conversationId, { page: 1, pageSize: 60 }),
    enabled: conversationId.length > 0,
    refetchInterval: 8_000,
  });

  useEffect(() => {
    if (conversationId) {
      void chatApi.markRead(conversationId).catch(() => undefined);
    }
  }, [conversationId, messagesQuery.data?.totalCount]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile', 'chat', 'detail', conversationId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile', 'chat', 'messages', conversationId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile', 'chat', 'list'] }),
    ]);
  };

  const sendMutation = useMutation({
    mutationFn: () =>
      chatApi.sendMessage(conversationId, {
        messageType: attachments[0]?.attachmentKind ?? ChatMessageType.Text,
        textContent: draft.trim() || null,
        attachmentIds: attachments.map((a) => a.id),
        clientMessageId: `mob-${Date.now()}`,
      }),
    onSuccess: () => {
      setDraft('');
      setAttachments([]);
      setErrMsg(null);
      void refresh();
    },
    onError: (err) => setErrMsg(errorMessage(err, locale)),
  });

  const escalateMutation = useMutation({
    mutationFn: () => chatApi.requestHumanEscalation(conversationId),
    onSuccess: () => void refresh(),
    onError: (err) => setErrMsg(errorMessage(err, locale)),
  });

  const takeoverMutation = useMutation({
    mutationFn: () => chatApi.takeover(conversationId, detailQuery.data?.summary.rowVersion),
    onSuccess: () => void refresh(),
    onError: (err) => setErrMsg(errorMessage(err, locale)),
  });

  const handbackMutation = useMutation({
    mutationFn: () => chatApi.handbackToAi(conversationId),
    onSuccess: () => void refresh(),
    onError: (err) => setErrMsg(errorMessage(err, locale)),
  });

  const pickAttachment = async (isVoice: boolean) => {
    if (!conversationId) return;
    setErrMsg(null);
    const picked = await DocumentPicker.getDocumentAsync({
      type: isVoice ? ['audio/*'] : ['image/*', 'application/pdf', 'audio/*', 'video/*'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]) return;

    const asset = picked.assets[0];
    setUploading(true);
    try {
      const contentType = asset.mimeType ?? (isVoice ? 'audio/mp4' : 'application/pdf');
      const prep = await chatApi.prepareAttachment(conversationId, {
        fileName: asset.name,
        contentType,
        sizeBytes: asset.size ?? 1024,
        isVoiceNote: isVoice,
      });

      const fileResponse = await fetch(asset.uri);
      const blob = await fileResponse.blob();
      const putRes = await fetch(prep.uploadUrl, {
        method: prep.method,
        headers: { 'Content-Type': contentType, ...prep.requiredHeaders },
        body: blob,
      });
      if (!putRes.ok) throw new Error('Upload failed');

      const confirmed = await chatApi.confirmAttachment(conversationId, prep.attachmentId);
      setAttachments((prev) => [...prev, confirmed]);
    } catch (err) {
      setErrMsg(errorMessage(err, locale));
    } finally {
      setUploading(false);
    }
  };

  const summary = detailQuery.data?.summary;
  const isClosed =
    summary?.state === ConversationState.Closed || summary?.state === ConversationState.Archived;
  const mustTakeover = isDeveloper && summary && summary.state !== ConversationState.HumanActive && !isClosed;

  return (
    <Screen
      title={summary ? (isDeveloper ? summary.brokerageName : summary.developerName) : t.title}
      subtitle={summary?.contextProjectName ?? t.subtitle}
      action={<Button small variant="glass" label={locale === 'ar' ? 'رجوع' : 'Back'} onPress={() => router.back()} />}
      onRefresh={refresh}
    >
      <QueryView query={detailQuery}>
        {(detail) => {
          const s = detail.summary;
          return (
            <View style={{ gap: 12 }}>
              {/* Transparency Banner */}
              <Card hero={s.state === ConversationState.HumanActive} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Pill
                    tone={s.state === ConversationState.HumanActive ? 'gold' : 'success'}
                    label={
                      s.state === ConversationState.HumanActive
                        ? t.identity.humanBadge
                        : s.state === ConversationState.WaitingForHuman
                          ? t.states.waitingForHuman
                          : t.identity.aiBadge
                    }
                  />
                  {s.contextProjectId && (
                    <Button
                      small
                      variant="glass"
                      label={t.actions.openProject}
                      onPress={() =>
                        router.push(
                          (isDeveloper ? `/project/${s.contextProjectId}` : `/marketplace/project/${s.contextProjectId}`) as never,
                        )
                      }
                    />
                  )}
                </View>
                <Txt look="small" color={s.state === ConversationState.HumanActive ? colors.white : colors.slate900}>
                  {s.state === ConversationState.HumanActive
                    ? t.identity.humanBanner(s.activeHumanDisplayName ?? t.identity.humanBadge)
                    : s.state === ConversationState.WaitingForHuman
                      ? t.identity.waitingBanner
                      : t.identity.aiBanner}
                </Txt>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {!isDeveloper && s.state === ConversationState.AiActive && (
                    <Button
                      small
                      variant="glass"
                      label={t.actions.requestHuman}
                      busy={escalateMutation.isPending}
                      onPress={() => escalateMutation.mutate()}
                    />
                  )}
                  {isDeveloper && !isClosed && s.state !== ConversationState.HumanActive && (
                    <Button
                      small
                      label={t.actions.takeover}
                      busy={takeoverMutation.isPending}
                      onPress={() => takeoverMutation.mutate()}
                    />
                  )}
                  {isDeveloper && s.state === ConversationState.HumanActive && (
                    <Button
                      small
                      variant="glass"
                      label={t.actions.handbackToAi}
                      busy={handbackMutation.isPending}
                      onPress={() => handbackMutation.mutate()}
                    />
                  )}
                </View>
              </Card>

              {/* Messages */}
              <QueryView query={messagesQuery}>
                {(page) => (
                  <View style={{ gap: 8 }}>
                    {page.items.map((msg) => {
                      const roleLabel =
                        msg.senderType === ChatSenderType.AiAssistant
                          ? t.identity.aiBadge
                          : msg.senderType === ChatSenderType.DeveloperHuman
                            ? t.identity.humanBadge
                            : msg.senderType === ChatSenderType.System
                              ? t.identity.systemBadge
                              : t.identity.brokerBadge;

                      return (
                        <Card key={msg.id} style={{ gap: 6 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                            <Txt look="small" bold>
                              {msg.senderDisplayName} · {roleLabel}
                            </Txt>
                            <Txt look="small" color={colors.slate500}>
                              {formatDate(msg.createdAtUtc, locale)}
                            </Txt>
                          </View>
                          {msg.textContent && (
                            <Txt>
                              {msg.senderType === ChatSenderType.System ? systemNoticeText(msg.textContent, locale) : msg.textContent}
                            </Txt>
                          )}

                          {msg.attachments.map((att) => (
                            <Button
                              key={att.id}
                              small
                              variant="glass"
                              label={`📎 ${att.fileName}`}
                              onPress={() => void Linking.openURL(att.downloadUrl)}
                            />
                          ))}

                          {msg.referencedUnits.map((unit) => (
                            <View
                              key={unit.unitId}
                              style={{
                                borderWidth: 1,
                                borderColor: colors.glassBorder,
                                borderRadius: 10,
                                padding: 8,
                                gap: 2,
                              }}
                            >
                              <Txt look="small" bold>
                                {unit.projectName} {unit.unitCode ? `· ${unit.unitCode}` : ''}
                              </Txt>
                              <Txt look="small" bold color={colors.emeraldDeep}>
                                {formatMoney(unit.price, locale)} · {unit.areaSqm} m²
                              </Txt>
                            </View>
                          ))}
                        </Card>
                      );
                    })}
                  </View>
                )}
              </QueryView>

              {/* Composer */}
              {!isClosed && !mustTakeover && (
                <Card style={{ gap: 8 }}>
                  {attachments.length > 0 && (
                    <Txt look="small" color={colors.slate500}>
                      {attachments.map((a) => `📎 ${a.fileName}`).join(' · ')}
                    </Txt>
                  )}
                  {errMsg && (
                    <Txt look="small" color={colors.danger}>
                      {errMsg}
                    </Txt>
                  )}
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t.composerPlaceholder}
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
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      small
                      variant="glass"
                      label={t.actions.voiceNote}
                      busy={uploading}
                      onPress={() => void pickAttachment(true)}
                    />
                    <Button
                      small
                      variant="glass"
                      label={t.actions.attachFile}
                      busy={uploading}
                      onPress={() => void pickAttachment(false)}
                    />
                    <Button
                      small
                      label={t.actions.send}
                      busy={sendMutation.isPending}
                      disabled={!draft.trim() && attachments.length === 0}
                      onPress={() => sendMutation.mutate()}
                    />
                  </View>
                </Card>
              )}
            </View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
