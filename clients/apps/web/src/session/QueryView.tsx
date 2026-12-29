import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { GlassButton, Notice, Skeleton, useLocale, type SkeletonShape } from '@yallabroker/ui';
import type { ReactNode } from 'react';

const copy = {
  en: { loading: 'Loading…', retry: 'Try again' },
  ar: { loading: 'بنحمّل…', retry: 'حاول تاني' },
};

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  fullPage?: boolean;
  /** What the page will look like, to draw its outline while it loads. */
  shape?: SkeletonShape;
  children: (data: T) => ReactNode;
}

/** Shows the outline of the page, an error with a retry button, or the data. */
export function QueryView<T>({ query, fullPage = false, shape = 'list', children }: QueryViewProps<T>) {
  const { locale } = useLocale();
  const t = copy[locale];

  if (query.data !== undefined) return children(query.data);
  if (!query.isError) return <Skeleton shape={fullPage ? 'app' : shape} label={t.loading} />;
  return (
    <div className={fullPage ? 'mx-auto max-w-3xl p-6' : undefined}>
      <Notice
        tone="danger"
        action={
          <GlassButton variant="glass" size="sm" onClick={() => void query.refetch()}>
            {t.retry}
          </GlassButton>
        }
      >
        {errorMessage(query.error, locale)}
      </Notice>
    </div>
  );
}
