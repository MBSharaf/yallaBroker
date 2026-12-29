import { useQuery } from '@tanstack/react-query';
import { canOfferDealFor, CompanyType, crmApi, DealStatus, formatDate, formatMoney, LeadReviewDecision, LeadStatus, MembershipStatus, type LeadReviewDecisionValue, type LeadSummary } from '@yallabroker/core';
import { clientControlCopy, crmCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import Handshake from 'lucide-react-native/icons/handshake';
import Phone from 'lucide-react-native/icons/phone';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { LeadFollowUps } from '../../../control/FollowUps';
import { CRM_KEY, membersQuery } from '../../../control/queries';
import { ReasonSheet } from '../../../control/ReasonSheet';
import { ClientTiming } from '../../../crm/ClientTiming';
import { HistoryCard } from '../../../crm/HistoryCard';
import { NotesCard } from '../../../crm/NotesCard';
import { leadTone } from '../../../crm/tones';
import { useLocale, useTr } from '../../../session/locale';
import { usePermissions } from '../../../session/permissions';
import { useCurrentUser } from '../../../session/session';
import { useAction } from '../../../session/useAction';
import { Button } from '../../../ui/Button';
import { Card } from '../../../ui/Card';
import { Line } from '../../../ui/Facts';
import { Field } from '../../../ui/Field';
import { Notice, Pill } from '../../../ui/Pill';
import { QueryView, Screen } from '../../../ui/Screen';
import { Select } from '../../../ui/Select';
import { Sheet } from '../../../ui/Sheet';
import { Txt } from '../../../ui/Txt';

export default function MobileLeadDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const user = useCurrentUser();
  const { can } = usePermissions();
  const isDeveloper = user.data?.companyType === CompanyType.Developer;
  const detail = useQuery({ queryKey: [...CRM_KEY, 'lead', id], queryFn: () => crmApi.getLead(id), enabled: id !== '', staleTime: 0 });
  return (
    <Screen title={detail.data?.summary.customerFullName ?? t.receipt.reference} subtitle={detail.data?.summary.referenceCode} onRefresh={detail.refetch} refreshing={detail.isRefetching}>
      <QueryView query={detail} shape="page">
        {({ summary, notes, history }) => (
          <>
            <Card>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                <Pill tone={leadTone(summary.status)} label={t.leadStatuses[summary.status] ?? ''} />
                <ClientTiming lead={summary} isDeveloper={isDeveloper} />
              </View>
              <Line label={t.registerForm.customerPhone}><Txt code look="small" bold selectable>{summary.customerPhone}</Txt></Line>
              <Line label={t.registerForm.project}>{[summary.projectName, summary.unitCode].filter(Boolean).join(' · ')}</Line>
              <Line label={isDeveloper ? t.fields.brokerage : t.registerForm.developer}>{isDeveloper ? `${summary.brokerageName} · ${summary.brokerDisplayName}` : summary.developerName}</Line>
              {summary.customerBudget !== null && <Line label={t.registerForm.customerBudget}>{formatMoney(summary.customerBudget, locale)}</Line>}
              <Line label={t.fields.submitted}>{formatDate(summary.submittedAtUtc, locale)}</Line>
              {/* A hidden number has no digits to call. */}
              {/^\+?\d[\d\s]+$/.test(summary.customerPhone) && <Button small variant="glass" icon={Phone} label={locale === 'ar' ? 'اتصل بالعميل' : 'Call the client'} onPress={() => void Linking.openURL(`tel:${summary.customerPhone.replaceAll(' ', '')}`)} />}
            </Card>
            {summary.rejectionReason && <Notice tone="danger">{`${t.pipeline.rejectionBanner} ${summary.rejectionReason}`}</Notice>}
            {!isDeveloper && !summary.canBrokerEditCoreFields && <Notice tone="success">{t.pipeline.coreLockedBanner}</Notice>}
            {!isDeveloper && canOfferDealFor(summary) && <Button variant="warm" icon={Handshake} label={clientControlCopy[locale].offer} onPress={() => router.push(`/crm/offer-deal?leadId=${summary.id}`)} />}
            {!isDeveloper && summary.updateRequestMessage && summary.status === LeadStatus.UpdateRequested && <Notice tone="gold">{`${t.pipeline.updateRequestedBanner} ${summary.updateRequestMessage}`}</Notice>}
            {!isDeveloper && summary.canBrokerEditCoreFields && can('pipeline.leads.edit_allowed') && <EditClient key={summary.rowVersion} lead={summary} />}
            {isDeveloper && can('leads.assign') && <Assign lead={summary} />}
            {isDeveloper && can('leads.approve') && summary.status !== LeadStatus.Converted && <Review lead={summary} />}
            <LeadFollowUps leadId={summary.id} />
            <NotesCard notes={notes} isDeveloper={isDeveloper} onAdd={(note) => crmApi.addLeadNote(id, note)} />
            <HistoryCard items={history} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** The developer's answer: accept, ask for more, refuse, or open a deal. */
function Review({ lead }: { lead: LeadSummary }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = crmCopy[locale].developerCrm.actions;
  const { can } = usePermissions();
  const [asking, setAsking] = useState<LeadReviewDecisionValue>();
  const review = useAction((body: { decision: LeadReviewDecisionValue; reasonOrMessage?: string }) => crmApi.reviewLead(lead.id, body), { refresh: [CRM_KEY], onDone: () => setAsking(undefined) });
  const convert = useAction(() => crmApi.convertLeadToDeal(lead.id, { dealValue: lead.customerBudget ?? 0, initialStatus: DealStatus.Accepted }), {
    refresh: [CRM_KEY],
    onDone: ({ summary }) => router.replace(`/crm/deal/${summary.id}`),
  });
  const error = convert.error ?? (asking === undefined ? review.error : undefined);
  const isRefusal = asking === LeadReviewDecision.Reject;
  return (
    <Card>
      <Txt look="heading">{tr('Your answer', 'ردك على البروكر')}</Txt>
      {error && <Notice tone="danger">{error}</Notice>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {lead.status !== LeadStatus.Accepted && <Button small label={t.accept} busy={review.busy && asking === undefined} onPress={() => review.run({ decision: LeadReviewDecision.Accept })} />}
        {can('deals.create') && <Button small variant={lead.status === LeadStatus.Accepted ? 'primary' : 'glass'} label={t.convertToDeal} busy={convert.busy} onPress={() => convert.run()} />}
        <Button small variant="glass" label={t.requestUpdate} onPress={() => setAsking(LeadReviewDecision.RequestUpdate)} />
        {can('leads.reject') && lead.status !== LeadStatus.Rejected && <Button small variant="danger" label={t.reject} onPress={() => setAsking(LeadReviewDecision.Reject)} />}
      </View>
      {asking !== undefined && (
        <ReasonSheet
          danger={isRefusal}
          title={isRefusal ? t.reject : t.requestUpdate}
          label={t.reasonPlaceholder}
          confirm={isRefusal ? t.reject : t.requestUpdate}
          maxLength={1000}
          busy={review.busy}
          error={review.error}
          onClose={() => setAsking(undefined)}
          onConfirm={(reasonOrMessage) => review.run({ decision: asking, reasonOrMessage })}
        />
      )}
    </Card>
  );
}

/** Who in the developer's team follows this client. */
function Assign({ lead }: { lead: LeadSummary }) {
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const members = useQuery(membersQuery).data ?? [];
  const assign = useAction((userId: string) => crmApi.assignLead(lead.id, userId), { refresh: [CRM_KEY] });
  const active = members.filter((member) => member.status === MembershipStatus.Active);
  if (active.length === 0) return null;
  return (
    <Card>
      {assign.error && <Notice tone="danger">{assign.error}</Notice>}
      <Select label={t.developerCrm.actions.assignEmployee} placeholder={t.fields.unassigned} value={lead.assignedEmployeeUserId ?? ''} options={active.map((member) => ({ value: member.userId, label: member.fullName }))} onChange={(userId) => assign.run(userId)} />
    </Card>
  );
}

/** A broker corrects the client's name or number until the developer accepts the client. */
function EditClient({ lead }: { lead: LeadSummary }) {
  const { locale } = useLocale();
  const tr = useTr();
  const t = crmCopy[locale].registerForm;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(lead.customerFullName);
  const [phone, setPhone] = useState(lead.customerPhone);
  const save = useAction(() => crmApi.updateLeadByBroker(lead.id, { customerFullName: name.trim(), customerPhone: phone.trim(), customerEmail: lead.customerEmail, customerBudget: lead.customerBudget, leadSource: lead.leadSource, rowVersion: lead.rowVersion }), {
    refresh: [CRM_KEY],
    onDone: () => setOpen(false),
  });
  const title = tr('Correct the client', 'عدّل بيانات العميل');
  return (
    <>
      <Button variant="glass" label={title} onPress={() => setOpen(true)} />
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <Field label={t.customerName} value={name} onChangeText={setName} maxLength={160} />
          <Field code label={t.customerPhone} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Button label={tr('Save', 'احفظ')} busy={save.busy} disabled={!name.trim() || !phone.trim()} onPress={() => save.run()} />
        </Sheet>
      )}
    </>
  );
}
