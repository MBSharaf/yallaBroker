import { admin, CompanyStatus, CompanyType, type CompanyDetail } from '@yallabroker/core';
import { adminCopy } from '@yallabroker/core/copy';
import { GlassButton, GlassCard, GlassSwitch, Notice, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { usePermissions } from '../portal/permissions';
import { useAction } from '../session/useAction';
import { ReasonDialog } from './ReasonDialog';

interface CompanyDecisionCardProps {
  company: CompanyDetail;
}

export function CompanyDecisionCard({ company }: CompanyDecisionCardProps) {
  const { locale } = useLocale();
  const t = adminCopy[locale].detail;
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<'reject' | 'suspend'>();
  const { id, status } = company;

  const act = useAction((action: () => Promise<void>) => action(), {
    done: t.done,
    refresh: [['company', id], ['companies']],
    onDone: () => setDialog(undefined),
  });
  const open = status === CompanyStatus.Pending || status === CompanyStatus.UnderReview;
  const incomplete = company.missingRequiredDocumentCodes.length > 0;

  return (
    <GlassCard className="flex flex-col gap-4">
      <h3 className="font-semibold">{t.decision}</h3>
      {act.error && !dialog && <Notice tone="danger">{act.error}</Notice>}

      {status === CompanyStatus.Pending && can('platform.companies.verify') && (
        <GlassButton variant="glass" disabled={act.busy} onClick={() => act.run(() => admin.startReview(id))}>
          {t.startReview}
        </GlassButton>
      )}
      {open && can('platform.companies.approve') && (
        <>
          <GlassButton disabled={act.busy || incomplete} onClick={() => act.run(() => admin.approve(id))}>
            {t.approve}
          </GlassButton>
          {incomplete && <p className="text-sm text-ink-soft">{t.approveHint}</p>}
        </>
      )}
      {open && can('platform.companies.reject') && (
        <GlassButton variant="glass" className="text-danger" onClick={() => setDialog('reject')}>
          {t.reject}
        </GlassButton>
      )}
      {status === CompanyStatus.Approved && can('platform.companies.suspend') && (
        <GlassButton variant="glass" className="text-danger" onClick={() => setDialog('suspend')}>
          {t.suspend}
        </GlassButton>
      )}
      {status === CompanyStatus.Suspended && can('platform.companies.suspend') && (
        <GlassButton disabled={act.busy} onClick={() => act.run(() => admin.reactivate(id))}>
          {t.reactivate}
        </GlassButton>
      )}

      {company.companyType === CompanyType.Brokerage && can('platform.companies.vip_badge.manage') && (
        <div className="flex items-center justify-between gap-4 border-t border-ink/10 pt-4">
          <div>
            <p id="vip-label" className="text-sm font-semibold">
              {t.vip}
            </p>
            <p className="mt-1 text-xs text-ink-soft">{t.vipText}</p>
          </div>
          <GlassSwitch
            aria-labelledby="vip-label"
            checked={company.isPlatformVip}
            disabled={act.busy}
            onCheckedChange={(checked) => act.run(() => admin.setVip(id, checked))}
          />
        </div>
      )}

      {dialog && (
        <ReasonDialog
          kind={dialog}
          busy={act.busy}
          error={act.error}
          onClose={() => {
            setDialog(undefined);
            act.reset();
          }}
          onConfirm={(reason, allowResubmission) =>
            act.run(() =>
              dialog === 'reject'
                ? admin.reject(id, reason, allowResubmission)
                : admin.suspend(id, reason),
            )
          }
        />
      )}
    </GlassCard>
  );
}
