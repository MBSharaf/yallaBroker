import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  crmApi,
  errorMessage,
  formatDate,
  type CilReceipt,
  type RegisterLeadPayload,
} from '@yallabroker/core';
import { clientControlCopy, crmCopy } from '@yallabroker/core/copy';
import { burst, GlassButton, Modal, Notice, StatusPill, useLocale, useToast } from '@yallabroker/ui';
import { Check, CheckCircle2, Copy, ShieldCheck } from '@yallabroker/ui/icons';
import { useState, type FormEvent } from 'react';
import { developersQuery, projectDetailQuery, projectsSearchQuery } from '../marketplace/queries';
import { CRM_KEY } from './queries';

export interface RegisterCilModalProps {
  open: boolean;
  onClose: () => void;
  defaultDeveloperId?: string;
  defaultProjectId?: string;
  defaultUnitId?: string;
  onIssued?: (receipt: CilReceipt) => void;
}

const celebrate = (element: Element | null) => burst(element, 'confetti');

export function RegisterCilModal({
  open,
  onClose,
  defaultDeveloperId = '',
  defaultProjectId = '',
  defaultUnitId = '',
  onIssued,
}: RegisterCilModalProps) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const toast = useToast();
  const queryClient = useQueryClient();

  const [developerId, setDeveloperId] = useState(defaultDeveloperId);
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [unitId, setUnitId] = useState(defaultUnitId);
  const [customerFullName, setCustomerFullName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerBudget, setCustomerBudget] = useState('');
  const [initialNote, setInitialNote] = useState('');
  const [receipt, setReceipt] = useState<CilReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const developers = useQuery({ ...developersQuery(''), enabled: open });
  const projects = useQuery({
    ...projectsSearchQuery({ developerId: developerId || undefined, pageSize: 50 }),
    enabled: open && developerId !== '',
  });
  const projectDetail = useQuery({
    ...projectDetailQuery(projectId),
    enabled: open && projectId !== '',
  });

  const submit = useMutation({
    mutationFn: (payload: RegisterLeadPayload) => crmApi.registerLead(payload),
    onSuccess: (issued) => {
      setReceipt(issued);
      void queryClient.invalidateQueries({ queryKey: CRM_KEY });
      void queryClient.invalidateQueries({ queryKey: ['brokerage'] });
      onIssued?.(issued);
    },
    onError: (err) => toast(errorMessage(err, locale), 'danger'),
  });

  const handleClose = () => {
    setReceipt(null);
    setCopied(false);
    setCustomerFullName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerBudget('');
    setInitialNote('');
    onClose();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!developerId || !projectId || !customerFullName.trim() || !customerPhone.trim()) return;
    const parsedBudget = customerBudget.trim() ? Number(customerBudget) : null;
    submit.mutate({
      developerTenantId: developerId,
      projectId,
      unitId: unitId || null,
      customerFullName: customerFullName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim() || null,
      customerBudget: parsedBudget && Number.isFinite(parsedBudget) ? parsedBudget : null,
      currencyCode: 'EGP',
      leadSource: 'Broker Network',
      initialNote: initialNote.trim() || null,
    });
  };

  const copyRef = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(receipt.referenceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast(receipt.referenceCode, 'success');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={receipt ? t.receipt.title : t.registerForm.title}
      description={receipt ? t.receipt.subtitle : t.registerForm.subtitle}
      closeLabel={t.registerForm.cancel}
    >
      {receipt ? (
        <div className="flex flex-col gap-4">
          <div ref={celebrate} className="rounded-panel border border-emerald-deep/30 bg-mint-tint/40 p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <StatusPill tone="success">
                <ShieldCheck aria-hidden className="size-3.5" />
                {t.receipt.badge}
              </StatusPill>
              <CheckCircle2 aria-hidden className="size-6 text-emerald-deep" />
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-panel border border-hairline bg-canvas px-4 py-3">
              <div>
                <p className="text-xs font-semibold text-ink-soft">{t.receipt.reference}</p>
                <p className="tabular-nums text-lg font-semibold tracking-wide text-emerald-deep">
                  {receipt.referenceCode}
                </p>
              </div>
              <GlassButton type="button" variant="glass" size="sm" onClick={() => void copyRef()}>
                {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
                {copied ? t.receipt.copied : t.receipt.copyReference}
              </GlassButton>
            </div>

            <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
              <ReceiptRow label={t.receipt.timestamp} value={formatDate(receipt.submittedAtUtc, locale)} />
              {receipt.protectedUntilUtc && <ReceiptRow label={clientControlCopy[locale].protection} value={formatDate(receipt.protectedUntilUtc, locale)} />}
              <ReceiptRow label={t.receipt.customer} value={receipt.customerFullName} />
              <ReceiptRow label={t.receipt.developer} value={receipt.developerName} />
              <ReceiptRow label={t.receipt.project} value={receipt.projectName} />
              {receipt.unitCode && <ReceiptRow label={t.receipt.unit} value={receipt.unitCode} />}
              <ReceiptRow label={t.receipt.broker} value={`${receipt.brokerDisplayName} · ${receipt.brokerageName}`} />
            </dl>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <GlassButton
              type="button"
              variant="glass"
              onClick={() => {
                setReceipt(null);
                setCustomerFullName('');
                setCustomerPhone('');
                setCustomerEmail('');
                setCustomerBudget('');
                setInitialNote('');
              }}
            >
              {t.receipt.registerAnother}
            </GlassButton>
            <GlassButton type="button" variant="primary" onClick={handleClose}>
              {t.receipt.done}
            </GlassButton>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          {submit.isError && <Notice tone="danger">{errorMessage(submit.error, locale)}</Notice>}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.developer} *</span>
              <select
                required
                value={developerId}
                onChange={(e) => {
                  setDeveloperId(e.target.value);
                  setProjectId('');
                  setUnitId('');
                }}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="">{t.registerForm.selectDeveloper}</option>
                {(developers.data?.items ?? []).map((dev) => (
                  <option key={dev.id} value={dev.id}>
                    {dev.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.project} *</span>
              <select
                required
                disabled={!developerId}
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setUnitId('');
                }}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink disabled:opacity-60"
              >
                <option value="">{t.registerForm.selectProject}</option>
                {(projects.data?.items ?? []).map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {projectDetail.data && projectDetail.data.units.length > 0 && (
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.unit}</span>
              <select
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              >
                <option value="">{t.registerForm.anyUnit}</option>
                {projectDetail.data.units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.customerName} *</span>
              <input
                required
                type="text"
                value={customerFullName}
                onChange={(e) => setCustomerFullName(e.target.value)}
                placeholder={t.registerForm.customerNamePlaceholder}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.customerPhone} *</span>
              <input
                required
                type="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={t.registerForm.customerPhonePlaceholder}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.customerEmail}</span>
              <input
                type="email"
                dir="ltr"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
              <span>{t.registerForm.customerBudget}</span>
              <input
                type="number"
                min={0}
                step="any"
                value={customerBudget}
                onChange={(e) => setCustomerBudget(e.target.value)}
                className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-soft">
            <span>{t.registerForm.initialNote}</span>
            <textarea
              rows={2}
              value={initialNote}
              onChange={(e) => setInitialNote(e.target.value)}
              placeholder={t.registerForm.initialNotePlaceholder}
              className="rounded-panel border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <GlassButton type="button" variant="ghost" onClick={handleClose}>
              {t.registerForm.cancel}
            </GlassButton>
            <GlassButton type="submit" variant="primary" busy={submit.isPending}>
              {submit.isPending ? t.registerForm.submitting : t.registerForm.submit}
            </GlassButton>
          </div>
        </form>
      )}
    </Modal>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-soft">{label}</dt>
      <dd className="font-semibold text-ink wrap-anywhere">{value}</dd>
    </div>
  );
}
