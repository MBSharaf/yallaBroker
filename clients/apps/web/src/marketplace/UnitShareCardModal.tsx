import { useQuery } from '@tanstack/react-query';
import { formatCurrency } from '@yallabroker/core';
import { catalogCopy, marketplaceCopy } from '@yallabroker/core/copy';
import { buttonClass, cn, GlassButton, Modal, useLocale, useToast } from '@yallabroker/ui';
import { Copy, MessageCircle } from '@yallabroker/ui/icons';
import { QueryView } from '../session/QueryView';
import { shareCardQuery } from './queries';

interface UnitShareCardModalProps {
  unitId: string;
  onClose: () => void;
}

export function UnitShareCardModal({ unitId, onClose }: UnitShareCardModalProps) {
  const { locale } = useLocale();
  const t = marketplaceCopy[locale];
  const cat = catalogCopy[locale];
  const notify = useToast();
  const card = useQuery(shareCardQuery(unitId));

  const copyText = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => notify(t.actions.copied),
      () => notify(t.actions.copyBlocked, 'danger'),
    );

  return (
    <Modal
      open
      size="wide"
      onClose={onClose}
      closeLabel={cat.close}
      title={t.shareCard.title}
      description={t.shareCard.subtitle}
    >
      <QueryView query={card}>
        {(data) => {
          const shareText = locale === 'ar' ? data.shareTextAr : data.shareTextEn;
          return (
            <div className="flex flex-col gap-5">
              {data.coverImageUrl && (
                <div className="aspect-video overflow-hidden rounded-panel bg-surface-muted">
                  <img
                    src={data.coverImageUrl}
                    alt={data.projectName}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="size-full object-cover"
                  />
                </div>
              )}
              <div className="rounded-panel border border-emerald-deep/15 bg-mint-tint/40 p-4">
                <p className="text-xs font-semibold text-emerald-deep">{data.developerName}</p>
                <h3 className="mt-0.5 text-lg font-semibold text-ink">{data.projectName}</h3>
                <p className="text-sm text-ink-soft">
                  {data.district} · {data.city}
                </p>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-ink-soft">{t.shareCard.price}</dt>
                    <dd className="font-semibold text-emerald-deep tabular-nums">
                      <bdi>{formatCurrency(data.price, data.currencyCode, locale)}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-soft">{t.shareCard.area}</dt>
                    <dd className="font-semibold tabular-nums">{t.areaSqm(data.areaSqm)}</dd>
                  </div>
                  {data.installmentYears !== null && (
                    <div>
                      <dt className="text-xs text-ink-soft">{t.shareCard.installments}</dt>
                      <dd className="font-semibold">{t.shareCard.years(data.installmentYears)}</dd>
                    </div>
                  )}
                </dl>
              </div>
              <pre
                dir={locale === 'ar' ? 'rtl' : 'ltr'}
                className="rounded-panel border border-hairline bg-canvas p-4 font-sans text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere"
              >
                {shareText}
              </pre>
              <div className="flex flex-wrap gap-2">
                <GlassButton size="sm" onClick={() => void copyText(data.shareTextAr)}>
                  <Copy aria-hidden className="size-4" />
                  {t.actions.copyArabic}
                </GlassButton>
                <GlassButton size="sm" variant="glass" onClick={() => void copyText(data.shareTextEn)}>
                  <Copy aria-hidden className="size-4" />
                  {t.actions.copyEnglish}
                </GlassButton>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonClass({ variant: 'glass', size: 'sm' }), 'ms-auto')}
                >
                  <MessageCircle aria-hidden className="size-4" />
                  {t.actions.openWhatsApp}
                </a>
              </div>
            </div>
          );
        }}
      </QueryView>
    </Modal>
  );
}
