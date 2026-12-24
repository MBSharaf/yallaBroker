import { useQuery } from '@tanstack/react-query';
import { companyControl, formatDate, formatMoney, PriceApprovalStatus, type PriceApproval } from '@yallabroker/core';
import { companyControlCopy } from '@yallabroker/core/copy';
import BadgeCheck from 'lucide-react-native/icons/badge-check';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import { useState } from 'react';
import { View } from 'react-native';
import { APPROVALS_KEY, approvalsQuery, PRICE_RULE_KEY, priceRuleQuery } from '../control/queries';
import { ReasonSheet } from '../control/ReasonSheet';
import { DEVELOPER_KEY } from '../developer/queries';
import { useLocale } from '../session/locale';
import { usePermissions } from '../session/permissions';
import { useAction } from '../session/useAction';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Empty } from '../ui/Empty';
import { Facts } from '../ui/Facts';
import { Field } from '../ui/Field';
import { Grid } from '../ui/Grid';
import { Notice, Pill, type Tone } from '../ui/Pill';
import { QueryView, Screen } from '../ui/Screen';
import { Sheet } from '../ui/Sheet';
import { colors } from '../ui/theme';
import { Txt } from '../ui/Txt';

const TONES: Record<PriceApproval['status'], Tone> = { 1: 'lime', 2: 'success', 3: 'danger' };
const MAX_LIMIT = 90;

/** Prices below the company's limit that wait for a manager, and the limit itself. */
export default function PriceApprovalsScreen() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const approvals = useQuery(approvalsQuery);
  return (
    <Screen wide title={locale === 'ar' ? 'موافقات الأسعار' : 'Price approvals'} onRefresh={approvals.refetch} refreshing={approvals.isRefetching}>
      <LimitCard />
      <QueryView query={approvals}>
        {(items) =>
          items.length === 0 ? <Empty icon={BadgeCheck} title={t.approvalsEmpty} text={t.approvalsEmptyText} /> : <Grid>{items.map((item) => <ApprovalCard key={item.id} item={item} />)}</Grid>
        }
      </QueryView>
    </Screen>
  );
}

function LimitCard() {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const rule = useQuery(priceRuleQuery).data;
  const [open, setOpen] = useState(false);
  if (!rule) return null;
  return (
    <Card>
      <Txt>{t.priceLimitNow(rule.maxDropPercent)}</Txt>
      {can('units.price.approve') && <Button small variant="glass" icon={SlidersHorizontal} label={t.priceLimit} onPress={() => setOpen(true)} />}
      {open && <LimitSheet now={rule.maxDropPercent} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function LimitSheet({ now, onClose }: { now: number | null; onClose: () => void }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const [percent, setPercent] = useState(now?.toString() ?? '');
  const save = useAction(() => companyControl.savePriceRule(percent.trim() ? Number(percent) : null), { refresh: [PRICE_RULE_KEY], onDone: onClose });
  const isValid = percent.trim() === '' || (Number(percent) >= 1 && Number(percent) <= MAX_LIMIT);
  return (
    <Sheet title={t.priceLimit} text={t.priceLimitText} onClose={onClose}>
      {save.error && <Notice tone="danger">{save.error}</Notice>}
      <Field code label={t.priceLimitField} hint={t.priceLimitHint} value={percent} onChangeText={setPercent} keyboardType="decimal-pad" />
      <Button label={t.save} busy={save.busy} disabled={!isValid} onPress={() => save.run()} />
    </Sheet>
  );
}

function ApprovalCard({ item }: { item: PriceApproval }) {
  const { locale } = useLocale();
  const t = companyControlCopy[locale];
  const { can } = usePermissions();
  const [refusing, setRefusing] = useState(false);
  const decide = useAction((body: { approve: boolean; reason?: string }) => companyControl.decidePriceApproval(item.id, body), {
    refresh: [APPROVALS_KEY, [...DEVELOPER_KEY]],
    onDone: () => setRefusing(false),
  });
  return (
    <Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Pill tone={TONES[item.status]} label={t.approvalStatuses[item.status]} />
        <Pill label={t.approvalDrop(Math.round((1 - item.newPrice / item.currentPrice) * 100))} />
      </View>
      <View>
        <Txt look="heading" code>{item.unitCode}</Txt>
        <Txt look="small" color={colors.slate600}>{item.projectName}</Txt>
      </View>
      <Facts items={[{ label: t.logBefore, value: formatMoney(item.currentPrice, locale) }, { label: t.logAfter, value: formatMoney(item.newPrice, locale) }]} />
      <Txt look="small" color={colors.slate600}>{t.approvalBy(item.requestedByName ?? t.noName)} · {formatDate(item.createdAtUtc, locale)}</Txt>
      {item.note && <Txt look="small">{item.note}</Txt>}
      {item.decisionReason && <Txt look="small">{t.reason}: {item.decisionReason}</Txt>}
      {decide.error && !refusing && <Notice tone="danger">{decide.error}</Notice>}
      {item.status === PriceApprovalStatus.Waiting && can('units.price.approve') && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button small label={t.approve} accessibilityLabel={`${t.approve}: ${item.unitCode}`} busy={decide.busy} onPress={() => decide.run({ approve: true })} />
          <Button small variant="danger" label={t.refuse} accessibilityLabel={`${t.refuse}: ${item.unitCode}`} disabled={decide.busy} onPress={() => setRefusing(true)} />
        </View>
      )}
      {refusing && <ReasonSheet title={t.refuseTitle} label={t.reason} confirm={t.refuse} maxLength={500} busy={decide.busy} error={decide.error} onClose={() => setRefusing(false)} onConfirm={(reason) => decide.run({ approve: false, reason })} />}
    </Card>
  );
}
