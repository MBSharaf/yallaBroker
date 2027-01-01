import type { CompanyLogItem } from '../companyControl';
import { catalogCopy } from './catalog';
import { companyControlCopy } from './companyControl';
import type { Locale } from '../errors';
import { formatMoney } from '../format';

const MONEY = new Set(['Price', 'NewPrice', 'CurrentPrice', 'Amount', 'SalesValue', 'OfferPrice']);

/** What a line of the log says. A server that is newer than the app can write an action that has no words here yet. */
export function companyLogAction(action: string, locale: Locale) {
  const { logActions, logOther } = companyControlCopy[locale];
  return logActions[action] ?? logOther;
}

/** The changed values that have a name people know. Ids and internal fields are left out. */
export function companyLogValues(json: string | null, item: CompanyLogItem, locale: Locale) {
  let values: unknown;
  try {
    values = json ? JSON.parse(json) : null;
  } catch {
    return '';
  }
  if (typeof values !== 'object' || values === null) return '';
  const names = companyControlCopy[locale].logValues;
  return Object.entries(values as Record<string, unknown>)
    .filter(([key, value]) => key in names && (typeof value === 'string' || typeof value === 'number'))
    // Only the numbers of a unit's status have words here.
    .filter(([key]) => key !== 'Status' || item.entityType === 'Unit')
    .map(([key, value]) => {
      const text = MONEY.has(key) ? formatMoney(Number(value), locale) : key === 'Status' ? (catalogCopy[locale].unitStatus[value as 1] ?? String(value)) : String(value);
      return `${names[key]}: ${text}`;
    })
    .join(' · ');
}
