import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

export interface TopbarProps {
  title: string;
  subtitle?: string;
  search?: { label: string; placeholder: string; onSearch: (query: string) => void };
  actions?: ReactNode;
}

export function Topbar({ title, subtitle, search, actions }: TopbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="me-auto min-w-0">
        <h1 className="text-2xl font-extrabold text-balance">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {search && (
        <form
          role="search"
          className="relative w-full md:w-80"
          onSubmit={(event) => {
            event.preventDefault();
            search.onSearch(String(new FormData(event.currentTarget).get('q')).trim());
          }}
        >
          <Search
            aria-hidden
            className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            type="search"
            name="q"
            aria-label={search.label}
            placeholder={search.placeholder}
            className="h-11 w-full rounded-full border border-hairline bg-surface ps-11 pe-4 text-sm text-ink placeholder:text-ink-muted shadow-xs transition-colors focus:border-ink/25"
          />
        </form>
      )}
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}
