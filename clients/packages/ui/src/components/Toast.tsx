import { Toast } from '@base-ui/react/toast';
import { CircleCheck, TriangleAlert } from '../icons';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useLocale } from '../locale/LocaleProvider';
import { haptic } from '../motion/haptic';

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
        className="yb-glass-card flex items-center gap-3 bg-surface/95 p-4 text-sm font-semibold text-ink transition-[opacity,translate,scale] duration-400 ease-(--yb-out) data-ending-style:translate-y-2 data-ending-style:opacity-0 data-starting-style:translate-y-6 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
      >
        <Icon
          aria-hidden
          className={cn('yb-toast-icon size-5 shrink-0', failed ? 'text-danger' : 'text-emerald-accent')}
        />
        <Toast.Title>{toast.title}</Toast.Title>
      </Toast.Root>
    );
  });
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  return (
    <Toast.Provider timeout={5000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport aria-label={locale === 'ar' ? 'التنبيهات' : 'Notifications'} className="yb-toasts fixed z-60 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

/** Returns `notify(message, tone)`. Use it for results the user does not have to act on. */
export function useToast() {
  const manager = Toast.useToastManager();
  return (title: string, tone: ToastTone = 'success') => {
    haptic(tone === 'danger' ? 'wrong' : 'done');
    return manager.add({ title, type: tone });
  };
}
