import { ActorType, CompanyStatus, CompanyType, type CurrentUser } from '@yallabroker/core';

/** The owner of an approved developer company. */
export const COMPANY_USER: CurrentUser = {
  userId: 'u-1',
  email: 'salma@example.com',
  fullName: 'Salma Adel',
  actorType: ActorType.CompanyEmployee,
  companyId: 'c-1',
  companyName: 'Palm Homes',
  companyType: CompanyType.Developer,
  companyStatus: CompanyStatus.Approved,
  isCompanyOwner: true,
  isPlatformVip: false,
  platformRole: null,
  emailConfirmed: true,
  mfaEnabled: false,
};
