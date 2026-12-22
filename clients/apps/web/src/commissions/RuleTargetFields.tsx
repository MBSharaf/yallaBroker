import { useQuery } from '@tanstack/react-query';
import { CommissionRuleScope, type CommissionRuleScopeValue, type CreateCommissionRulePayload } from '@yallabroker/core';
import { catalogCopy } from '@yallabroker/core/copy';
import { SelectField, TextField, useLocale } from '@yallabroker/ui';
import { useState } from 'react';
import { allUnitsQuery, brokerageSearchQuery, projectsQuery } from '../developer/queries';

const copy = {
  en: { project: 'Project', unit: 'Unit', brokerage: 'Brokerage name', pick: 'Choose…', hint: 'Type two letters, then choose.', company: 'Company', none: 'No brokerage has this name.', kind: 'Unit type', from: 'Deal value from', to: 'To (optional)' },
  ar: { project: 'المشروع', unit: 'الوحدة', brokerage: 'اسم شركة التسويق', pick: 'اختار…', hint: 'اكتب حرفين، وبعدها اختار الشركة.', company: 'الشركة', none: 'مفيش شركة بالاسم ده.', kind: 'نوع الوحدة', from: 'قيمة الصفقة من', to: 'لحد (اختياري)' },
};

export type RuleTarget = Pick<
  CreateCommissionRulePayload,
  'projectId' | 'brokerageTenantId' | 'unitType' | 'unitId' | 'minDealValue' | 'maxDealValue'
>;

/** Asks for what the rule applies to, so that a rule "for one company" always names the company. */
export function RuleTargetFields({ scope, value, onChange }: { scope: CommissionRuleScopeValue; value: RuleTarget; onChange: (value: RuleTarget) => void }) {
  const { locale } = useLocale();
  const t = copy[locale];
  const [name, setName] = useState('');
  const needsProject = scope === CommissionRuleScope.Project || scope === CommissionRuleScope.SpecificUnit;
  const projects = useQuery({ ...projectsQuery, enabled: needsProject });
  const units = useQuery({ ...allUnitsQuery(value.projectId ?? ''), enabled: scope === CommissionRuleScope.SpecificUnit && Boolean(value.projectId) });
  const companies = useQuery({ ...brokerageSearchQuery(name), enabled: scope === CommissionRuleScope.BrokerageCompany && name.length > 1 });
  const first = { value: '', label: t.pick };

  if (needsProject) {
    return (
      <>
        <SelectField
          name="ruleProject"
          label={t.project}
          required
          value={value.projectId ?? ''}
          onChange={(event) => onChange({ projectId: event.target.value || null })}
          options={[first, ...(projects.data ?? []).map((project) => ({ value: project.id, label: project.name }))]}
        />
        {scope === CommissionRuleScope.SpecificUnit && (
          <SelectField
            name="ruleUnit"
            label={t.unit}
            required
            value={value.unitId ?? ''}
            onChange={(event) => onChange({ ...value, unitId: event.target.value || null })}
            options={[first, ...(units.data ?? []).map((unit) => ({ value: unit.id, label: unit.code }))]}
          />
        )}
      </>
    );
  }
  if (scope === CommissionRuleScope.BrokerageCompany) {
    return (
      <>
        <TextField name="ruleBrokerageName" label={t.brokerage} hint={t.hint} value={name} onChange={(event) => setName(event.target.value.trimStart())} />
        {companies.data?.length === 0 ? (
          <p role="status" className="s-sub">{t.none}</p>
        ) : (
          <SelectField
            name="ruleBrokerage"
            label={t.company}
            required
            value={value.brokerageTenantId ?? ''}
            onChange={(event) => onChange({ brokerageTenantId: event.target.value || null })}
            options={[first, ...(companies.data ?? []).map((company) => ({ value: company.id, label: company.name }))]}
          />
        )}
      </>
    );
  }
  if (scope === CommissionRuleScope.UnitType) {
    return (
      <SelectField
        name="ruleUnitType"
        label={t.kind}
        required
        value={String(value.unitType ?? '')}
        onChange={(event) => onChange({ unitType: event.target.value ? Number(event.target.value) : null })}
        options={[first, ...Object.entries(catalogCopy[locale].unitTypes).map(([id, label]) => ({ value: id, label }))]}
      />
    );
  }
  if (scope === CommissionRuleScope.DealValueTier) {
    return (
      <>
        <TextField name="ruleFrom" label={t.from} type="number" min={0} required value={value.minDealValue ?? ''} onChange={(event) => onChange({ ...value, minDealValue: event.target.value ? Number(event.target.value) : null })} />
        <TextField name="ruleTo" label={t.to} type="number" min={value.minDealValue ?? 0} value={value.maxDealValue ?? ''} onChange={(event) => onChange({ ...value, maxDealValue: event.target.value ? Number(event.target.value) : null })} />
      </>
    );
  }
  return null;
}
