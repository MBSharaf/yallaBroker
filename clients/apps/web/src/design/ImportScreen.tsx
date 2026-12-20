import { DataTable, FileDrop, GlassButton, GlassCard, GlassSwitch, Modal, Notice, StatusPill, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { DIFF, type DiffKind } from './sample';
import { useTr } from './useTr';

const SPREADSHEETS = ['.xlsx', '.csv'];
const TONE: Record<DiffKind, 'gold' | 'danger' | 'success' | 'neutral'> = {
  price: 'gold',
  status: 'danger',
  new: 'success',
  plan: 'neutral',
};

/** Nothing is changed before the confirmation: upload, review the differences, then publish. */
export function ImportScreen() {
  const { locale } = useLocale();
  const tr = useTr();
  const [fileName, setFileName] = useState<string>();
  const [wrongType, setWrongType] = useState(false);
  const [early, setEarly] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [published, setPublished] = useState(false);
  const count = (kind: DiffKind) => DIFF.filter((row) => row.kind === kind).length;
  const kindLabel: Record<DiffKind, string> = {
    price: tr('Price', 'السعر'),
    status: tr('Status', 'الحالة'),
    new: tr('New unit', 'وحدة جديدة'),
    plan: tr('Payment plan', 'خطة السداد'),
  };

  return (
    <div className="flex flex-col gap-6">
      <GlassCard className="grid items-center gap-6 lg:grid-cols-2">
        <FileDrop
          label={tr('Price sheet', 'قائمة الأسعار')}
          hint={tr('XLSX or CSV, in any column order', 'XLSX أو CSV بأي ترتيب للأعمدة')}
          accept={SPREADSHEETS.join(',')}
          fileName={fileName}
          error={wrongType ? tr('Choose an XLSX or CSV file.', 'اختر ملف XLSX أو CSV.') : undefined}
          labels={{ prompt: tr('Click to upload or drag & drop', 'اضغط للرفع أو اسحب الملف هنا'), replace: tr('Replace file', 'استبدال الملف') }}
          onSelect={(file) => {
            const accepted = SPREADSHEETS.some((type) => file.name.toLowerCase().endsWith(type));
            setWrongType(!accepted);
            if (!accepted) return;
            setFileName(file.name);
            setPublished(false);
          }}
        />
        {fileName ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="success">{tr(`${DIFF.length} changes found`, `${DIFF.length} تغييرات`)}</StatusPill>
              <StatusPill tone="gold">{tr(`${count('price')} price updates`, `${count('price')} تحديثات أسعار`)}</StatusPill>
              <StatusPill tone="danger">{tr(`${count('status')} sold`, `${count('status')} مباعة`)}</StatusPill>
              <StatusPill tone="success">{tr('0 errors', 'بدون أخطاء')}</StatusPill>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-panel border border-vip-gold/40 bg-vip-gold-bg p-4">
              <span id="early-label" className="text-sm font-semibold text-vip-gold-ink">
                {tr('New units: 48h VIP early access', 'الوحدات الجديدة: إتاحة مبكرة لـVIP 48 ساعة')}
              </span>
              <GlassSwitch aria-labelledby="early-label" checked={early} onCheckedChange={setEarly} />
            </div>
          </div>
        ) : (
          <p className="text-ink-soft">
            {tr('The AI agent matches the columns, then shows you every difference. Your units change only after you confirm.', 'يطابق المساعد الذكي الأعمدة ثم يعرض لك كل الفروق. لا تتغير وحداتك إلا بعد تأكيدك.')}
          </p>
        )}
      </GlassCard>

      {published && <Notice tone="success">{tr('Published. Brokers now see the new prices.', 'تم النشر. يرى الوسطاء الأسعار الجديدة الآن.')}</Notice>}
      {fileName && !published && (
        <GlassCard>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-lg font-bold">{tr('Review Before Publishing', 'راجع قبل النشر')}</h2>
            <GlassButton onClick={() => setConfirming(true)}>{tr(`Publish ${DIFF.length} Changes`, `نشر ${DIFF.length} تغييرات`)}</GlassButton>
          </div>
          <DataTable
            label={tr('Differences', 'الفروق')}
            rows={DIFF}
            rowKey={(row) => row.code}
            columns={[
              { key: 'code', header: tr('Unit', 'الوحدة'), cell: (row) => <bdi dir="ltr" className="font-semibold">{row.code}</bdi> },
              { key: 'details', header: tr('Type & area', 'النوع والمساحة'), cell: (row) => row.details[locale] },
              { key: 'before', header: tr('Now', 'الحالي'), cell: (row) => <span className="text-ink-soft tabular-nums">{row.before[locale]}</span> },
              { key: 'after', header: tr('In the sheet', 'في الملف'), cell: (row) => <span className="font-semibold tabular-nums">{row.after[locale]}</span> },
              { key: 'kind', header: tr('Change', 'التغيير'), cell: (row) => <StatusPill tone={TONE[row.kind]}>{kindLabel[row.kind]}</StatusPill> },
            ]}
          />
        </GlassCard>
      )}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        closeLabel={tr('Close', 'إغلاق')}
        title={tr('Publish These Changes?', 'نشر هذه التغييرات؟')}
        description={tr('Either every change is saved, or none.', 'إما أن تُحفظ كل التغييرات أو لا يُحفظ أي منها.')}
      >
        <GlassButton
          className="w-full"
          onClick={() => {
            setConfirming(false);
            setPublished(true);
          }}
        >
          {tr('Publish', 'نشر')}
        </GlassButton>
      </Modal>
    </div>
  );
}
