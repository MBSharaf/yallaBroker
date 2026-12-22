import { followsApi } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { GlassButton, useLocale } from '@yallabroker/ui';
import { BellOff, BellPlus } from '@yallabroker/ui/icons';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { FOLLOWS_KEY } from './queries';

interface FollowDeveloperButtonProps {
  developerId: string;
  isFollowing: boolean;
}

export function FollowDeveloperButton({ developerId, isFollowing }: FollowDeveloperButtonProps) {
  const { locale } = useLocale();
  const t = notificationsCopy[locale];
  const { can } = usePermissions();

  const toggle = useAction(
    async (currentlyFollowing: boolean) => {
      if (currentlyFollowing) await followsApi.unfollow(developerId);
      else await followsApi.follow(developerId);
    },
    {
      done: isFollowing ? t.actions.unfollowedToast : t.actions.followedToast,
      refresh: [FOLLOWS_KEY],
    },
  );

  if (!can('marketplace.follow.manage')) return null;

  return (
    <GlassButton
      size="sm"
      variant={isFollowing ? 'primary' : 'glass'}
      aria-pressed={isFollowing}
      disabled={toggle.busy}
      onClick={() => toggle.run(isFollowing)}
    >
      {isFollowing ? <BellOff aria-hidden className="size-3.5" /> : <BellPlus aria-hidden className="size-3.5" />}
      {isFollowing ? t.actions.following : t.actions.follow}
    </GlassButton>
  );
}
