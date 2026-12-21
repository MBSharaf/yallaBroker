import { Dialog } from '@base-ui/react/dialog';
import { cn, type NavItem } from '@yallabroker/ui';
import { X } from 'lucide-react';

export interface SpatialAppLauncherProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  closeLabel: string;
  items: NavItem[];
  activeId: string;
  onNavigate: (item: NavItem) => void;
}

/**
 * Floating spatial module grid triggered by the 4-dot grid button in the top bar.
 * Gives 1-click access to all permitted modules without cluttering the 3D studio stage with a heavy sidebar.
 */
export function SpatialAppLauncher({
  open,
  onClose,
  title,
  subtitle,
  closeLabel,
  items,
  activeId,
  onNavigate,
}: SpatialAppLauncherProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/28 backdrop-blur-[4px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Viewport className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
          <Dialog.Popup className="yb-glass-card w-full max-w-2xl bg-surface/96 p-6 shadow-2xl transition-[opacity,scale] duration-200 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-extrabold text-ink">{title}</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-ink-soft">
                  {subtitle}
                </Dialog.Description>
              </div>
              <Dialog.Close
                aria-label={closeLabel}
                className="grid size-9 cursor-pointer place-items-center rounded-full bg-surface-muted text-ink-soft transition-colors hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </Dialog.Close>
            </div>

            <nav aria-label={title} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {items.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onNavigate(item);
                      onClose();
                    }}
                    className={cn(
                      'group flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-start transition-all',
                      active
                        ? 'spatial-pill-mint shadow-xs'
                        : 'border-hairline bg-surface-muted/60 text-ink hover:-translate-y-0.5 hover:bg-surface hover:shadow-sm',
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl transition-colors',
                        active
                          ? 'bg-[#002C14]/12 text-[#002C14]'
                          : 'bg-surface text-ink-soft group-hover:text-ink',
                      )}
                    >
                      <Icon aria-hidden className="size-4" strokeWidth={1.85} />
                    </span>
                    <span className="min-w-0 flex-1 text-xs leading-snug font-bold">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                          active ? 'bg-[#002C14] text-white' : 'bg-[#DBD5FB] text-[#1C1347]',
                        )}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
