import { CompanyType } from '@yallabroker/core';
import { notificationsCopy } from '@yallabroker/core/copy';
import { useLocale } from '../session/locale';
import { useCurrentUser } from '../session/session';

/** The words that differ between a developer, a brokerage, and everybody else. */
export function useAudienceCopy() {
  const { locale } = useLocale();
  const type = useCurrentUser().data?.companyType;
  const audience = type === CompanyType.Developer ? 'developer' : type === CompanyType.Brokerage ? 'brokerage' : 'other';
  return notificationsCopy[locale].audiences[audience];
}
