import { useQuery } from '@tanstack/react-query';
import { formatDate } from '@yallabroker/core';
import { activityText, teamCopy } from '@yallabroker/core/copy';
import { useLocale } from '@yallabroker/ui';
import { QueryView } from '../session/QueryView';
import { activityQuery } from './queries';

interface MemberActivityListProps {
  membershipId: string;
}

export function MemberActivityList({ membershipId }: MemberActivityListProps) {
  const { locale } = useLocale();
  const t = teamCopy[locale];
  const activity = useQuery(activityQuery(membershipId));

  return (
    <QueryView query={activity}>
      {(items) =>
        items.length === 0 ? (
          <p className="py-8 text-center text-ink-soft">{t.member.noActivity}</p>
        ) : (
          <ol className="flex flex-col divide-y divide-ink/10">
            {items.map((entry) => (
              <li key={entry.id} className="py-3 text-sm">
                <bdi className="block font-medium">{activityText(entry.summary, locale)}</bdi>
                <span className="text-ink-soft">{formatDate(entry.occurredAtUtc, locale)}</span>
              </li>
            ))}
          </ol>
        )
      }
    </QueryView>
  );
}
