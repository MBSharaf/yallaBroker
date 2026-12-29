import { useIsMutating, useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AR_NOUNS,
  countAr,
  assistantWait,
  chatApi,
  ChatSenderType,
  ConversationState,
  errorMessage,
  formatDate,
  formatMoney,
  notYetIn,
  outgoingAsMessage,
  outgoingPayload,
  writeMessage,
  type ChatAttachment,
  type ChatMessage,
  type ConversationDetail,
  type OutgoingMessage,
} from '@yallabroker/core';
import { systemNoticeText, type ChatCopy } from '@yallabroker/core/copy';
import { cn, Dots, GlassButton, GlassCard, haptic, StatusPill, useLocale } from '@yallabroker/ui';
import {
  Bot,
  CheckCircle2,
  Hand,
  Headset,
  Loader2,
  Mic,
  Paperclip,
  Send,
  Square,
  UserCheck,
  XCircle,
} from '@yallabroker/ui/icons';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { CONVERSATION_STATE_TONE, conversationStateLabel } from './chatStyles';
import { MessageFile } from './MessageFile';
import { chatMessagesQuery } from './queries';
import { TakeoverDialog } from './TakeoverDialog';

/** How long a message that failed stays, with its button to try again. */
const KEEP_UNSENT = 60 * 60_000;

interface ChatThreadPaneProps {
  detail: ConversationDetail;
  t: ChatCopy;
  isDeveloper: boolean;
  typingUser: string | null;
}

function Typing({ text, fromBroker }: { text: string; fromBroker: boolean }) {
  return (
    <p role="status" className={cn('s-msg yb-thinking', fromBroker ? 'b' : 'ai')}>
      <Dots />
      {text}
    </p>
  );
}

/** Shown while the broker's question is the newest message and the assistant has not answered it yet. */
function AssistantTyping({ last, text }: { last: ChatMessage | undefined; text: string }) {
  const [left, setLeft] = useState(() => assistantWait(last));
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft(0), left);
    return () => clearTimeout(timer);
  }, [left]);
  return left > 0 && <Typing text={text} fromBroker={false} />;
}

export function ChatThreadPane({ detail, t, isDeveloper, typingUser }: ChatThreadPaneProps) {
  const { locale } = useLocale();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const { summary } = detail;
  const user = useUser();
  const [params] = useSearchParams();
  // The popup that calls an employee leads here, so the next question is already open.
  const [joining, setJoining] = useState(params.get('join') === '1');

  const [draft, setDraft] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const messagesQuery = useQuery(chatMessagesQuery(summary.id));

  useEffect(() => {
    void chatApi.markRead(summary.id).catch(() => undefined);
  }, [summary.id, messagesQuery.data?.totalCount]);

  const outgoingCount = useIsMutating({ mutationKey: ['chat', 'send', summary.id] });
  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messagesQuery.data?.items.length, outgoingCount]);

  const invalidateConversation = () => {
    void queryClient.invalidateQueries({ queryKey: ['chat', 'detail', summary.id] });
    void queryClient.invalidateQueries({ queryKey: ['chat', 'messages', summary.id] });
    void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
    void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
  };

  // A message shows the moment it is sent. The next one waits for it, so the order stays.
  const sendKey = ['chat', 'send', summary.id];
  const { mutate: send } = useMutation({
    mutationKey: sendKey,
    scope: { id: sendKey.join('/') },
    gcTime: KEEP_UNSENT,
    mutationFn: (message: OutgoingMessage) => chatApi.sendMessage(summary.id, outgoingPayload(message)),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: ['chat', 'detail', summary.id] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['chat', 'developer-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['chat', 'messages', summary.id] });
    },
    onError: () => haptic('wrong'),
  });
  const sending = useMutationState({
    filters: { mutationKey: sendKey, predicate: ({ state }) => state.status === 'pending' || state.status === 'error' },
    select: (mutation) => ({ mutation, message: mutation.state.variables as OutgoingMessage, error: mutation.state.error }),
  });
  const outgoing = notYetIn(messagesQuery.data?.items ?? [], sending);

  const escalateMutation = useMutation({
    mutationFn: () => chatApi.requestHumanEscalation(summary.id),
    onSuccess: invalidateConversation,
  });

  const takeoverMutation = useMutation({
    mutationFn: () => chatApi.takeover(summary.id, summary.rowVersion),
    onSuccess: invalidateConversation,
    onSettled: () => setJoining(false),
  });

  const handbackMutation = useMutation({
    mutationFn: () => chatApi.handbackToAi(summary.id),
    onSuccess: invalidateConversation,
  });

  const closeMutation = useMutation({
    mutationFn: () => chatApi.closeConversation(summary.id),
    onSuccess: invalidateConversation,
  });

  const uploadChatFile = async (file: File, isVoiceNote = false, durationSeconds?: number) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const prep = await chatApi.prepareAttachment(summary.id, {
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        durationSeconds: durationSeconds ?? null,
        isVoiceNote,
      });

      const putRes = await fetch(prep.uploadUrl, {
        method: prep.method,
        headers: { 'Content-Type': file.type || 'application/octet-stream', ...prep.requiredHeaders },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Upload failed');
      }

      const confirmed = await chatApi.confirmAttachment(summary.id, prep.attachmentId);
      setPendingAttachments((prev) => [...prev, confirmed]);
    } catch (err) {
      setUploadError(errorMessage(err, locale));
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadChatFile(file, false);
  };

  const handleToggleVoice = async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      fileInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      const startedAt = Date.now();
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const ext = mimeType.includes('webm') ? 'webm' : 'm4a';
        const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        const voiceFile = new File([blob], `voice_${Date.now()}.${ext}`, { type: mimeType });
        void uploadChatFile(voiceFile, true, duration);
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setUploadError(errorMessage(new Error('Microphone unavailable'), locale));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if ((!draft.trim() && pendingAttachments.length === 0)) return;
    send(
      writeMessage('web', {
        text: draft.trim(),
        files: pendingAttachments,
        senderType: isDeveloper ? ChatSenderType.DeveloperHuman : ChatSenderType.Broker,
        senderDisplayName: user.fullName,
      }),
    );
    setDraft('');
    setPendingAttachments([]);
    setUploadError(null);
  };

  const isClosed = summary.state === ConversationState.Closed || summary.state === ConversationState.Archived;
  const developerMustTakeoverFirst = isDeveloper && summary.state !== ConversationState.HumanActive && !isClosed;
  const assistantLabel = locale === 'ar' ? summary.assistantDisplayNameAr : summary.assistantDisplayNameEn;
  const activeError = takeoverMutation.error ?? handbackMutation.error ?? escalateMutation.error;

  return (
    <GlassCard className="flex min-h-[34rem] flex-col gap-0 overflow-hidden p-0!">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="s-h2 truncate">
              <bdi>{isDeveloper ? summary.brokerDisplayName : summary.developerName}</bdi>
            </h2>
            <StatusPill tone={CONVERSATION_STATE_TONE[summary.state]}>
              {conversationStateLabel(summary.state, t)}
            </StatusPill>
          </div>
          <p className="s-sub mt-0.5">
            {isDeveloper && <><bdi>{summary.brokerageName}</bdi> · </>}
            {summary.state === ConversationState.HumanActive && summary.activeHumanDisplayName
              ? `${t.identity.humanBadge}: ${summary.activeHumanDisplayName}`
              : `${t.identity.aiBadge}: ${assistantLabel}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isDeveloper && summary.state === ConversationState.AiActive && can('broker_chat.send') && (
            <GlassButton
              size="sm"
              variant="glass"
              busy={escalateMutation.isPending}
              onClick={() => escalateMutation.mutate()}
            >
              <Headset aria-hidden className="size-4" />
              {t.actions.requestHuman}
            </GlassButton>
          )}

          {isDeveloper && !isClosed && summary.state !== ConversationState.HumanActive && can('chat.takeover') && (
            <GlassButton
              size="sm"
              variant="primary"
              busy={takeoverMutation.isPending}
              onClick={() => setJoining(true)}
            >
              <Hand aria-hidden className="size-4" />
              {t.actions.takeover}
            </GlassButton>
          )}

          {isDeveloper && summary.state === ConversationState.HumanActive && can('chat.handback') && (
            <GlassButton
              size="sm"
              variant="glass"
              busy={handbackMutation.isPending}
              onClick={() => handbackMutation.mutate()}
            >
              <Bot aria-hidden className="size-4" />
              {t.actions.handbackToAi}
            </GlassButton>
          )}

          {isDeveloper && !isClosed && can('chat.close') && (
            <GlassButton
              size="sm"
              variant="ghost"
              busy={closeMutation.isPending}
              onClick={() => closeMutation.mutate()}
            >
              <XCircle aria-hidden className="size-4" />
              {t.actions.closeChat}
            </GlassButton>
          )}
        </div>
      </div>

      {/* Transparency Banner (PART 10.8) */}
      <div
        className={cn(
          'flex items-center gap-2 border-b border-hairline px-5 py-2.5 text-xs font-medium',
          summary.state === ConversationState.HumanActive
            ? 'bg-emerald-deep/10 text-emerald-deep'
            : summary.state === ConversationState.WaitingForHuman
              ? 'bg-[#f3fbcf] text-[#4f5c0b] dark:bg-[#e2f378]/12 dark:text-[#e8f2b4]'
              : 'bg-surface-muted text-ink-soft',
        )}
      >
        {summary.state === ConversationState.HumanActive ? (
          <>
            <UserCheck aria-hidden className="size-4 shrink-0" />
            <span>{t.identity.humanBanner(summary.activeHumanDisplayName ?? t.identity.humanBadge)}</span>
          </>
        ) : summary.state === ConversationState.WaitingForHuman ? (
          <>
            <Headset aria-hidden className="size-4 shrink-0" />
            <span>{t.identity.waitingBanner}</span>
          </>
        ) : isClosed ? (
          <span>{t.identity.closedBanner}</span>
        ) : (
          <>
            <Bot aria-hidden className="size-4 shrink-0 text-emerald-deep" />
            <span>{t.identity.aiBanner}</span>
          </>
        )}
      </div>

      {/* Messages Feed */}
      <div className="s-msgs max-h-[30rem] flex-1 overflow-y-auto px-4">
        <QueryView query={messagesQuery} shape="thread">
          {(page) =>
            page.items.length + outgoing.length === 0 ? (
              <p className="my-auto text-center text-sm text-ink-soft">{t.composerPlaceholder}</p>
            ) : (
              <>
                {page.items.map((msg) => (
                  <MessageBubble key={msg.clientMessageId ?? msg.id} message={msg} isDeveloper={isDeveloper} t={t} locale={locale} />
                ))}
                {outgoing.map(({ mutation, message, error }) => (
                  <MessageBubble key={message.clientMessageId} message={outgoingAsMessage(summary.id, message)} isDeveloper={isDeveloper} t={t} locale={locale}>
                    {error ? (
                      <span role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-xs font-medium">
                        {t.notSent}: {errorMessage(error, locale)}
                        <button
                          type="button"
                          className="s-pill s-sm"
                          onClick={() => {
                            queryClient.getMutationCache().remove(mutation);
                            send(message);
                          }}
                        >
                          {t.actions.retry}
                        </button>
                      </span>
                    ) : (
                      <span className="mt-1 text-xs opacity-75">{t.sending}</span>
                    )}
                  </MessageBubble>
                ))}
                {typingUser ? (
                  <Typing text={t.typingText(typingUser)} fromBroker={isDeveloper} />
                ) : (
                  summary.state === ConversationState.AiActive && (
                    <AssistantTyping key={page.items.at(-1)?.id} last={page.items.at(-1)} text={t.typingText(assistantLabel)} />
                  )
                )}
                <div ref={bottomRef} />
              </>
            )
          }
        </QueryView>
      </div>

      {/* Pending Attachments & Error Strip */}
      {(pendingAttachments.length > 0 || uploadError || activeError) && (
        <div className="flex flex-col gap-2 border-t border-hairline bg-surface-muted px-5 py-2.5">
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {pendingAttachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-medium"
                >
                  <Paperclip aria-hidden className="size-3.5 text-emerald-deep" />
                  {att.fileName}
                  <button
                    type="button"
                    aria-label={t.actions.removeAttachment}
                    className="ms-1 text-ink-soft hover:text-ink"
                    onClick={() => setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {(uploadError || activeError) && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {uploadError ?? errorMessage(activeError, locale)}
            </p>
          )}
        </div>
      )}

      {/* Composer */}
      {!isClosed && (
        <form onSubmit={handleSubmit} className="border-t border-hairline p-4">
          {developerMustTakeoverFirst ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel bg-surface-muted px-4 py-3 text-sm">
              <span className="font-medium text-ink">{t.developerTakeoverNotice}</span>
              {can('chat.takeover') && (
                <GlassButton
                  type="button"
                  size="sm"
                  variant="primary"
                  busy={takeoverMutation.isPending}
                  onClick={() => setJoining(true)}
                >
                  <Hand aria-hidden className="size-4" />
                  {t.actions.takeover}
                </GlassButton>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept="image/jpeg,image/png,image/webp,application/pdf,.docx,.xlsx,audio/*,video/mp4,video/webm"
                onChange={handleFileChange}
              />
              <button
                type="button"
                aria-label={t.actions.attachFile}
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-ink-soft transition hover:border-emerald-deep hover:text-emerald-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-deep"
              >
                {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Paperclip className="size-4" />}
              </button>
              <button
                type="button"
                aria-label={isRecording ? t.actions.stopVoice : t.actions.voiceNote}
                disabled={isUploading}
                onClick={handleToggleVoice}
                className={cn(
                  'inline-flex size-10 shrink-0 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-deep',
                  isRecording
                    ? 'border-rose-500 bg-rose-500/15 text-rose-600'
                    : 'border-hairline bg-surface text-ink-soft hover:border-emerald-deep hover:text-emerald-deep',
                )}
              >
                {isRecording ? <Square className="size-4" /> : <Mic className="size-4" />}
              </button>
              <input
                type="text"
                dir="auto"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={isRecording ? t.actions.recordingVoice : t.composerPlaceholder}
                className="h-10 min-w-0 flex-1 rounded-xl border border-hairline bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-emerald-deep focus:outline-none focus:ring-2 focus:ring-emerald-deep/20"
              />
              <GlassButton
                type="submit"
                size="sm"
                variant="primary"
                disabled={isUploading || (!draft.trim() && pendingAttachments.length === 0)}
              >
                <Send aria-hidden className="size-4" />
                {t.actions.send}
              </GlassButton>
            </div>
          )}
        </form>
      )}
      {joining && developerMustTakeoverFirst && can('chat.takeover') && (
        <TakeoverDialog employeeName={user.fullName} busy={takeoverMutation.isPending} onClose={() => setJoining(false)} onConfirm={() => takeoverMutation.mutate()} />
      )}
    </GlassCard>
  );
}

const BUBBLE: Record<number, string> = {
  [ChatSenderType.Broker]: 'b',
  [ChatSenderType.AiAssistant]: 'ai',
  [ChatSenderType.DeveloperHuman]: 'hu',
};

interface MessageBubbleProps {
  message: ChatMessage;
  isDeveloper: boolean;
  t: ChatCopy;
  locale: 'ar' | 'en';
  /** In place of the time, while the message is not sent yet. */
  children?: ReactNode;
}

function MessageBubble({ message, isDeveloper, t, locale, children }: MessageBubbleProps) {
  if (message.senderType === ChatSenderType.System) {
    return (
      <p className="s-msg sys">{message.textContent && systemNoticeText(message.textContent, locale)}</p>
    );
  }

  const isMine =
    (isDeveloper && message.senderType === ChatSenderType.DeveloperHuman) ||
    (!isDeveloper && message.senderType === ChatSenderType.Broker);

  const badgeLabel =
    message.senderType === ChatSenderType.AiAssistant
      ? t.identity.aiBadge
      : message.senderType === ChatSenderType.DeveloperHuman
        ? t.identity.humanBadge
        : t.identity.brokerBadge;

  return (
    <div className={cn('s-msg', isMine && message.senderType === ChatSenderType.Broker ? 'hu' : BUBBLE[message.senderType], isMine ? 'self-end!' : 'self-start!')}>
      <small>
        {message.senderType === ChatSenderType.AiAssistant && <Bot aria-hidden className="size-3.5" />}
        <span><bdi>{message.senderDisplayName}</bdi>{locale === 'ar' ? '، ' : ', '}{badgeLabel}</span>
      </small>
      {message.textContent && <p dir="auto" className="leading-relaxed whitespace-pre-wrap">{message.textContent}</p>}

        {message.attachments.length > 0 && (
          <div className="mt-2 flex flex-col gap-2">
            {message.attachments.map((att) => (
              <MessageFile key={att.id} file={att} />
            ))}
          </div>
        )}

        {message.referencedUnits.length > 0 && (
          <div className="mt-2.5 grid gap-2">
            {message.referencedUnits.map((unit) => (
              <Link
                key={unit.unitId}
                to={isDeveloper ? `/portal/projects/${unit.projectId}` : `/portal/marketplace/projects/${unit.projectId}`}
                className="flex items-center justify-between gap-3 rounded-panel bg-surface px-3 py-2 text-sm text-ink transition hover:shadow-md"
              >
                <div>
                  <p className="font-semibold">
                    {unit.projectName} {unit.unitCode ? `· ${unit.unitCode}` : ''}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {locale === 'ar' ? `${unit.areaSqm} م²` : `${unit.areaSqm} m²`}
                    {unit.bedrooms ? (locale === 'ar' ? ` · ${countAr(unit.bedrooms, AR_NOUNS.room)}` : ` · ${unit.bedrooms} bedrooms`) : ''}
                  </p>
                </div>
                <span className="font-semibold text-emerald-deep">
                  {formatMoney(unit.price, locale)}
                </span>
              </Link>
            ))}
          </div>
        )}

      {children ?? (
        <small className="mt-1 mb-0! opacity-75">
          {formatDate(message.createdAtUtc, locale)}
          {isMine && (message.readByBrokerAtUtc || message.readByDeveloperAtUtc) && <CheckCircle2 aria-hidden className="size-3" />}
        </small>
      )}
    </div>
  );
}
