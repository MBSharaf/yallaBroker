import { buttonClass, GlassCard, useLocale } from '@yallabroker/ui';
import { Link } from 'react-router';

const copy = {
  notFound: {
    en: { title: 'Page not found', text: 'The link may be old or mistyped.' },
    ar: { title: 'الصفحة غير موجودة', text: 'قد يكون الرابط قديمًا أو به خطأ.' },
  },
  home: { en: 'Back to home', ar: 'العودة للرئيسية' },
};

export function NotFoundPage() {
  const { locale } = useLocale();
  const { title, text } = copy.notFound[locale];
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <title>{title}</title>
      <GlassCard className="max-w-md p-8 text-center">
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="mt-3 mb-6 text-ink-soft">{text}</p>
        <Link to="/" className={buttonClass()}>
          {copy.home[locale]}
        </Link>
      </GlassCard>
    </main>
  );
}
