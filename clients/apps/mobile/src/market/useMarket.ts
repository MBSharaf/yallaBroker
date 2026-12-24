import { useQuery } from '@tanstack/react-query';
import { chatApi, marketplace, type SavedTargetKindValue, type StartConversationPayload } from '@yallabroker/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Share } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction } from '../session/useAction';

export const MARKET_KEY = ['marketplace'];

/** What the signed-in broker saved. */
export function useSavedIds() {
  const { data } = useQuery({ queryKey: [...MARKET_KEY, 'saved'], queryFn: () => marketplace.saved() });
  return useMemo(() => new Set([...(data?.projects ?? []), ...(data?.units ?? [])].map((item) => item.id)), [data]);
}

export function useToggleSave(kind: SavedTargetKindValue, id: string, isSaved: boolean) {
  return useAction(() => (isSaved ? marketplace.unsave(kind, id) : marketplace.save(kind, id)), { refresh: [MARKET_KEY] });
}

/** Opens the phone's share list, with WhatsApp in it, and the text of the unit with its public link. */
export function useShareUnit(unitId: string) {
  const { locale } = useLocale();
  return useAction(() => marketplace.shareCard(unitId), {
    onDone: (card) => void Share.share({ message: locale === 'ar' ? card.shareTextAr : card.shareTextEn }),
  });
}

/** Opens a chat with the developer's assistant about a project or a unit. */
export function useAskAssistant(about: StartConversationPayload) {
  return useAction(() => chatApi.startConversation(about), { onDone: ({ summary }) => router.push(`/chat/${summary.id}`) });
}
