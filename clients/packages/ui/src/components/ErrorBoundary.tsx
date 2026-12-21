import { TriangleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { buttonClass, GlassButton } from './GlassButton';
import { GlassCard } from './GlassCard';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  homeHref?: string;
  onError?: (error: Error, info: ErrorInfo) => void;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

const COPY = {
  en: {
    title: 'Something went wrong',
    description: 'An unexpected error occurred while rendering this section. You can try again without losing your session.',
    retry: 'Try again',
    home: 'Back to home',
  },
  ar: {
    title: 'حدث خطأ غير متوقع',
    description: 'تعذّر عرض هذا الجزء بشكل سليم. يمكنك إعادة المحاولة الآن دون فقدان جلستك.',
    retry: 'إعادة المحاولة',
    home: 'العودة للرئيسية',
  },
} as const;

function currentLocale(): 'ar' | 'en' {
  if (typeof document !== 'undefined' && document.documentElement.lang === 'ar') {
    return 'ar';
  }
  return 'en';
}

/** Catches unexpected rendering errors so one broken widget never blanks the entire app. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.fallback) {
      return this.props.fallback;
    }

    const t = COPY[currentLocale()];
    return (
      <div className="mx-auto flex min-h-[40vh] max-w-xl items-center justify-center p-6">
        <GlassCard role="alert" className="flex w-full flex-col gap-5 sm:p-8">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-panel bg-danger-bg text-danger">
              <TriangleAlert aria-hidden className="size-6" />
            </span>
            <div>
              <h2 className="text-xl font-extrabold text-ink">{t.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{t.description}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <GlassButton onClick={this.handleReset}>{t.retry}</GlassButton>
            {this.props.homeHref && (
              <a href={this.props.homeHref} className={buttonClass({ variant: 'glass' })}>
                {t.home}
              </a>
            )}
          </div>
        </GlassCard>
      </div>
    );
  }
}
