import type { UseQueryResult } from '@tanstack/react-query';
import { errorMessage } from '@yallabroker/core';
import { GlassButton, Notice, useLocale } from '@yallabroker/ui';
import type { ReactNode } from 'react';

const copy = {
  en: { loading: 'Loading…', retry: 'Try again' },
  ar: { loading: 'جارٍ التحميل…', retry: 'حاول مرة أخرى' },
};

interface QueryViewProps<T> {
  query: UseQueryResult<T>;
  fullPage?: boolean;
  children: (data: T) => ReactNode;
}

/** Shows a skeleton, an error with a retry button, or the data. */
export function QueryView<T>({ query, fullPage = false, children }: QueryViewProps<T>) {
  const { locale } = useLocale();
  const t = copy[locale];

  if (query.data !== undefined) return children(query.data);
  return (
    <div className={fullPage ? 'mx-auto max-w-3xl p-6' : undefined}>
      {query.isError ? (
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
      ) : (
        <div role="status" className="flex flex-col gap-3">
          <span className="sr-only">{t.loading}</span>
          {['w-1/3', 'w-full', 'w-full', 'w-2/3'].map((width, index) => (
            <span
              key={index}
              className={`h-12 animate-pulse rounded-panel bg-ink/5 motion-reduce:animate-none ${width}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
