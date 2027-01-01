import { describe, expect, it } from 'vitest';
import { unitExtraFacts } from './copy';
import { NO_EXTRAS, PaymentFrequency, readUnitExtras, unitExtraValues } from './unitExtras';

describe('the place and the payment terms of a unit', () => {
  it('lists only the filled values, and keeps "No" and zero', () => {
    const facts = unitExtraFacts({ ...NO_EXTRAS, building: 'B3', facesStreet: false, maintenanceDeposit: 0 }, 'en');
    expect(facts.map((fact) => fact.label)).toEqual(['Building', 'On a street', 'Maintenance deposit']);
    expect(facts[1]?.value).toBe('No');
  });

  it('says a frequency and an area in words', () => {
    const extras = { ...NO_EXTRAS, outdoorAreaSqm: 45.5, paymentFrequency: PaymentFrequency.Quarterly };
    expect(unitExtraFacts(extras, 'ar').map((fact) => fact.value)).toEqual(['45.5 م²', 'ربع سنوي']);
  });

  it('returns nothing for a unit without extras', () => {
    expect(unitExtraFacts(null, 'en')).toEqual([]);
    expect(unitExtraFacts(undefined, 'en')).toEqual([]);
  });

  it('reads back exactly what it put in a form', () => {
    const extras = { ...NO_EXTRAS, building: 'B3', facesStreet: false, maintenanceDeposit: 0, paymentFrequency: 2 };
    expect(readUnitExtras(unitExtraValues(extras))).toEqual(extras);
    expect(readUnitExtras(unitExtraValues(null))).toEqual(NO_EXTRAS);
  });
});
