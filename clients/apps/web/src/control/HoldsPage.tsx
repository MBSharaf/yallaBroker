import { useQuery } from '@tanstack/react-query';
import { clientControl, CompanyType, formatDate, UnitHoldStatus, type UnitHold } from '@yallabroker/core';
import { clientControlCopy } from '@yallabroker/core/copy';
import { buttonClass, EmptyState, GlassButton, GlassCard, Modal, Notice, StatusPill, TextField, useLocale, type StatusPillProps } from '@yallabroker/ui';
import { Clock } from '@yallabroker/ui/icons';
import { useState } from 'react';
import { Link } from 'react-router';
import { onFields } from '../account/onFields';
import { usePermissions } from '../portal/permissions';
import { QueryView } from '../session/QueryView';
import { useUser } from '../session/session';
import { useAction } from '../session/useAction';
import { HOLDS_KEY, holdsQuery } from './queries';

const TONES: Record<UnitHold['status'], StatusPillProps['tone']> = { 1: 'lime', 2: 'success', 3: 'danger', 4: 'neutral', 5: 'neutral', 6: 'vip' };

const isOpen = ({ status }: UnitHold) => status === UnitHoldStatus.Requested || status === UnitHoldStatus.Active;

/** Hold requests on units: the developer answers them, the brokerage follows its own. */
export function HoldsPage() {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const isDeveloper = useUser().companyType === CompanyType.Developer;
  const holds = useQuery(holdsQuery);
  return (
    <QueryView query={holds} shape="table">
      {(items) =>
        items.length === 0 ? (
          <EmptyState
            title={isDeveloper ? t.holdsEmptyDeveloper : t.holdsEmptyBrokerage}
            text={isDeveloper ? t.holdsEmptyDeveloperText : t.holdsEmptyBrokerageText}
            icon={<Clock className="size-7" />}
          >
            {!isDeveloper && <Link to="/portal/marketplace" className={buttonClass({ variant: 'primary' })}>{t.goToMarket}</Link>}
          </EmptyState>
        ) : (
          <div className="s-row">
            {[true, false].map((open) => {
              const shown = items.filter((hold) => isOpen(hold) === open);
              return shown.length === 0 ? null : (
                <section key={String(open)}>
                  <h2 className="s-h2 mb-3 px-1.5">{open ? t.holdsOpen : t.holdsClosed}</h2>
                  <div className="s-row s-g3">{shown.map((hold) => <HoldCard key={hold.id} hold={hold} isDeveloper={isDeveloper} />)}</div>
                </section>
              );
            })}
          </div>
        )
      }
    </QueryView>
  );
}

function HoldCard({ hold, isDeveloper }: { hold: UnitHold; isDeveloper: boolean }) {
  const { locale } = useLocale();
  const t = clientControlCopy[locale];
  const { can } = usePermissions();
  const [refusing, setRefusing] = useState(false);
  // An approved or ended hold also changes the unit, which many screens show.
  const refresh = [HOLDS_KEY, ['catalog'], ['marketplace']];
  const decide = useAction((body: { approve: boolean; reason?: string }) => clientControl.decideHold(hold.id, body), { refresh, onDone: () => setRefusing(false) });
  const release = useAction(() => clientControl.releaseHold(hold.id), { refresh });
  const mayAct = isOpen(hold) && can(isDeveloper ? 'units.status.edit' : 'pipeline.leads.create');
  const waits = hold.status === UnitHoldStatus.Requested;
  const error = decide.error ?? release.error;
  return (
    <GlassCard className="flex flex-col gap-3">
      <div className="s-chips">
        <StatusPill tone={TONES[hold.status]}>{t.holdStatuses[hold.status]}</StatusPill>
        <StatusPill>{t.hours(hold.hours)}</StatusPill>
      </div>
      <div>
        <h3 className="s-h2"><bdi dir="ltr">{hold.unitCode}</bdi></h3>
        <p className="s-sub"><bdi>{hold.projectName}</bdi></p>
      </div>
      <p className="text-sm wrap-anywhere">
        {isDeveloper ? t.holdBy(hold.requestedByName, hold.brokerageName) : t.holdBy(hold.requestedByName, hold.developerName)}
        {hold.customerFullName && <><br />{t.holdFor(hold.customerFullName)}</>}
      </p>
      {hold.note && <p className="s-sub wrap-anywhere">{hold.note}</p>}
      {hold.decisionReason && <Notice tone="danger">{hold.decisionReason}</Notice>}
      {hold.status === UnitHoldStatus.Active && hold.endsAtUtc && <p className="text-sm font-semibold">{t.holdEnds(formatDate(hold.endsAtUtc, locale))}</p>}
      {error && <Notice tone="danger">{error}</Notice>}
      {mayAct && (
        <div className="s-chips mt-auto">
          {isDeveloper && waits ? (
            <>
              <GlassButton size="sm" disabled={decide.busy} onClick={() => decide.run({ approve: true })}>{t.holdApprove}</GlassButton>
              <GlassButton size="sm" variant="glass" className="text-danger" onClick={() => setRefusing(true)}>{t.holdRefuse}</GlassButton>
            </>
          ) : (
            <GlassButton size="sm" variant="glass" disabled={release.busy} onClick={() => release.run()}>{waits ? t.holdCancel : t.holdRelease}</GlassButton>
          )}
        </div>
      )}
      <Modal open={refusing} onClose={() => setRefusing(false)} closeLabel={t.close} title={t.holdRefuseTitle}>
        <form className="flex flex-col gap-5" onSubmit={onFields<'reason'>(({ reason }) => decide.run({ approve: false, reason }))}>
          <TextField name="reason" label={t.holdReason} maxLength={300} required autoFocus />
          <GlassButton type="submit" variant="danger" disabled={decide.busy}>{t.holdRefuse}</GlassButton>
        </form>
      </Modal>
    </GlassCard>
  );
}
