import { Dialog } from '@base-ui/react/dialog';
import { type NavItem, useLocale } from '@yallabroker/ui';
import { ArrowUpRight, Bot, Search, X } from 'lucide-react';
import { useState } from 'react';

export interface SpatialCommandModalProps {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  onNavigate: (path: string) => void;
  canOpenChat: boolean;
}

/**
 * Spatial Command & Quick AI Jump Palette triggered by the center top-bar VoiceCommandPill.
 */
export function SpatialCommandModal({
  open,
  onClose,
  items,
  onNavigate,
  canOpenChat,
}: SpatialCommandModalProps) {
  const { locale } = useLocale();
  const ar = locale === 'ar';
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? items.filter((item) => item.label.toLowerCase().includes(trimmed) || item.id.toLowerCase().includes(trimmed))
    : items.slice(0, 8);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && handleClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/28 backdrop-blur-[4px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 grid place-items-start justify-items-center overflow-y-auto px-4 pt-20">
          <Dialog.Popup className="yb-glass-card w-full max-w-xl bg-surface/96 p-5 shadow-2xl transition-[opacity,scale] duration-200 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            <div className="flex items-center gap-3 rounded-full border border-hairline bg-surface-muted/80 px-4 py-2.5">
              <Search aria-hidden className="size-4 shrink-0 text-ink-muted" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  ar
                    ? 'ابحث عن قسم، مشروع، عمولات، أو افتح المساعد الذكي...'
                    : 'Jump to projects, commissions, knowledge, or AI assistant...'
                }
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
              <Dialog.Close
                aria-label={ar ? 'إغلاق' : 'Close'}
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </Dialog.Close>
            </div>

            {canOpenChat && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('/portal/chat');
                  handleClose();
                }}
                className="spatial-pill-mint mt-4 flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-start transition-transform hover:-translate-y-0.5"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#002C14]/12 text-[#002C14]">
                  <Bot aria-hidden className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-[#002C14]">
                    {ar ? 'فتح محادثات المساعد الذكي (AI Agent)' : 'Open AI Agent Conversations'}
                  </p>
                  <p className="truncate text-[11px] text-[#002C14]/75">
                    {ar
                      ? 'متابعة الردود الفورية والتدخل البشري في الوقت الفعلي'
                      : 'Monitor live AI responses and instant human takeover'}
                  </p>
                </div>
                <ArrowUpRight aria-hidden className="size-4 shrink-0 text-[#002C14] rtl:-scale-x-100" />
              </button>
            )}

            <div className="mt-4">
              <p className="px-2 text-[11px] font-semibold text-ink-muted">
                {ar ? 'الوصول السريع للأقسام' : 'Quick Navigation'}
              </p>
              {matches.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-soft">
                  {ar ? 'لا توجد نتائج مطابقة.' : 'No matching destinations.'}
                </p>
              ) : (
                <ul className="mt-2 flex max-h-72 flex-col gap-1 overflow-y-auto">
                  {matches.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigate(item.href);
                            handleClose();
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 text-start text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
                        >
                          <Icon aria-hidden className="size-4 text-ink-soft" />
                          <span className="flex-1 truncate">{item.label}</span>
                          <ArrowUpRight aria-hidden className="size-3.5 text-ink-muted rtl:-scale-x-100" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
