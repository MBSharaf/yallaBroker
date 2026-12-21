import { Toast } from '@base-ui/react/toast';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

type ToastTone = 'success' | 'danger';

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => {
    const failed = toast.type === 'danger';
    const Icon = failed ? TriangleAlert : CircleCheck;
    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        className="yb-glass-card flex items-center gap-3 bg-surface/95 p-4 text-sm font-semibold text-ink transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
      >
        <Icon
          aria-hidden
          className={cn('size-5 shrink-0', failed ? 'text-danger' : 'text-emerald-accent')}
        />
        <Toast.Title>{toast.title}</Toast.Title>
      </Toast.Root>
    );
  });
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider timeout={5000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed end-4 bottom-4 z-60 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

/** Returns `notify(message, tone)`. Use it for results the user does not have to act on. */
export function useToast() {
  const manager = Toast.useToastManager();
  return (title: string, tone: ToastTone = 'success') => manager.add({ title, type: tone });
}
