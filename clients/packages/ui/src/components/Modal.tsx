import { Dialog } from '@base-ui/react/dialog';
import { X } from '../icons';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { GlassButton } from './GlassButton';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  closeLabel: string;
  /** `wide` suits tables and permission lists. */
  size?: 'normal' | 'wide';
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  closeLabel,
  size = 'normal',
  children,
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[4px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Viewport className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
          <Dialog.Popup
            className={cn(
              'yb-glass-card s-modal w-full p-5 transition-[opacity,scale] duration-200 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none sm:p-7',
              size === 'wide' ? 'max-w-4xl' : 'max-w-lg',
            )}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
                {description && (
                  <Dialog.Description className="mt-1 text-sm text-ink-soft">
                    {description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close
                render={<GlassButton variant="ghost" size="icon" aria-label={closeLabel} />}
              >
                <X aria-hidden className="size-5" />
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
