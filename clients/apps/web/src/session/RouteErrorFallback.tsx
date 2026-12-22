import { buttonClass, GlassButton, GlassCard, useLocale } from '@yallabroker/ui';
import { TriangleAlert } from '@yallabroker/ui/icons';
import { isRouteErrorResponse, Link, useNavigate, useRouteError } from 'react-router';

const COPY = {
  en: {
    title: 'Unable to display this page',
    notFound: 'The page you requested could not be found.',
    unexpected: 'An unexpected error occurred. Try reloading this view or returning home.',
    retry: 'Try again',
    home: 'Back to home',
  },
  ar: {
    title: 'تعذّر عرض هذه الصفحة',
    notFound: 'الصفحة المطلوبة غير موجودة.',
    unexpected: 'حدث خطأ غير متوقع أثناء تحميل الصفحة. يمكنك إعادة المحاولة أو العودة للرئيسية.',
    retry: 'إعادة المحاولة',
    home: 'العودة للرئيسية',
  },
} as const;

export function RouteErrorFallback() {
  const { locale } = useLocale();
  const t = COPY[locale];
  const error = useRouteError();
  const navigate = useNavigate();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-xl items-center justify-center p-6">
      <GlassCard role="alert" className="flex w-full flex-col gap-5 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-panel bg-danger-bg text-danger">
            <TriangleAlert aria-hidden className="size-6" />
          </span>
          <div>
            <h1 className="text-xl font-semibold text-ink">{t.title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
              {isNotFound ? t.notFound : t.unexpected}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <GlassButton onClick={() => void navigate(0)}>{t.retry}</GlassButton>
          <Link to="/" className={buttonClass({ variant: 'glass' })}>
            {t.home}
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
