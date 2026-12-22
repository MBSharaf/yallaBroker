/**
 * The company behind the site, as the public pages show it. Fill a value in here and it appears on the
 * contact page and in the policies, on the web and in the app. An empty value is not shown at all.
 */
export interface BusinessDetails {
  /** Name in the commercial register. */
  legalName: Record<'en' | 'ar', string> | null;
  commercialRegisterNo: string | null;
  taxCardNo: string | null;
  address: Record<'en' | 'ar', string> | null;
  email: string | null;
  /** With the country code, for example +20 100 000 0000. */
  phone: string | null;
  /** With the country code. */
  whatsapp: string | null;
}

export const businessDetails: BusinessDetails = {
  legalName: null,
  commercialRegisterNo: null,
  taxCardNo: null,
  address: null,
  email: null,
  phone: '+20 102 454 9574',
  whatsapp: '+20 102 454 9574',
};
