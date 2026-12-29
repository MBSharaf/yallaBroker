import { useQuery } from '@tanstack/react-query';
import { chatApi, followsApi, marketplace, withPending, type SavedTargetKindValue, type StartConversationPayload, type Toggle } from '@yallabroker/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Share } from 'react-native';
import { useLocale } from '../session/locale';
import { useAction, usePending } from '../session/useAction';
import { feel } from '../ui/feel';

export const MARKET_KEY = ['marketplace'];

const SAVES = ['save'];
const FOLLOWS = ['follow'];

/** What the signed-in broker saved, with the hearts pressed a moment ago. */
export function useSavedIds() {
  const { data } = useQuery({ queryKey: [...MARKET_KEY, 'saved'], queryFn: () => marketplace.saved() });
  const pending = usePending(SAVES);
  return useMemo(() => withPending([...(data?.projects ?? []), ...(data?.units ?? [])].map((item) => item.id), pending), [data, pending]);
}

/** Shows at once. If the server refuses, it goes back and a message says why. */
export function useToggleSave(kind: SavedTargetKindValue) {
  return useAction(({ id, on }: Toggle) => (on ? marketplace.save(kind, id) : marketplace.unsave(kind, id)), {
    queue: SAVES,
    alertError: true,
    refresh: [[...MARKET_KEY, 'saved']],
  }).run;
}

/** The developers that the broker follows, with the button pressed a moment ago. */
export function useFollowedIds() {
  const { data } = useQuery({ queryKey: [...MARKET_KEY, 'follows', 'status'], queryFn: () => followsApi.status() });
  return withPending(data?.followedDeveloperIds ?? [], usePending(FOLLOWS));
}

export const usePendingFollows = () => usePending(FOLLOWS);

export function useToggleFollow() {
  const { run } = useAction(({ id, on }: Toggle) => (on ? followsApi.follow(id) : followsApi.unfollow(id)), {
    queue: FOLLOWS,
    alertError: true,
    refresh: [[...MARKET_KEY, 'follows']],
  });
  return (toggle: Toggle) => {
    feel('tap');
    run(toggle);
  };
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
