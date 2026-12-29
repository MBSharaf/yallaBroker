import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { useState, type ReactNode } from 'react';
import { X } from '../icons';
import { cn } from '../lib/cn';
import { haptic } from '../motion/haptic';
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

const isPhone = () => window.matchMedia('(max-width: 700px)').matches;

/** A dialog in the middle of a wide screen, and a sheet from the bottom of a phone. */
export function Modal(props: ModalProps) {
  // Chosen when it opens: turning the phone must not swap it, or what was typed in it is lost.
  const [sheet, setSheet] = useState(isPhone);
  const [wasOpen, setWasOpen] = useState(props.open);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setSheet(isPhone());
  }
  return sheet ? <Sheet {...props} /> : <Centred {...props} />;
}

function Sheet({ open, onClose, title, description, closeLabel, children }: ModalProps) {
  return (
    <Drawer.Root
      open={open}
      swipeDirection="down"
      onOpenChange={(next, { reason }) => {
        if (next) return;
        if (reason === 'swipe') haptic('tap');
        onClose();
      }}
    >
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Backdrop className="yb-sheet-back" />
          <Drawer.Viewport className="yb-sheet-view">
            <Drawer.Popup className="yb-sheet">
              <span aria-hidden className="yb-sheet-grip" />
              <div className="yb-sheet-head">
                <div>
                  <Drawer.Title className="text-lg font-semibold">{title}</Drawer.Title>
                  {description && <Drawer.Description className="mt-1 text-sm text-ink-soft">{description}</Drawer.Description>}
                </div>
                <Drawer.Close render={<GlassButton variant="ghost" size="icon" aria-label={closeLabel} />}>
                  <X aria-hidden className="size-5" />
                </Drawer.Close>
              </div>
              <Drawer.Content className="yb-sheet-body">{children}</Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
}

function Centred({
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
              'yb-glass-card s-modal w-full p-5 transition-[opacity,scale,translate] duration-350 ease-(--yb-out) outline-none data-ending-style:scale-97 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:translate-y-5 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none sm:p-7',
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
