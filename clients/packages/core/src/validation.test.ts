import { describe, expect, it } from 'vitest';
import type { DocumentRequirement } from './onboarding';
import { checkFile, flagMissing, formatNames } from './documents';
import { applicationSchema, type ApplicationForm } from './applicationSchema';

const valid: ApplicationForm = {
  role: 'developer',
  ownerFullName: 'Khaled Samir',
  ownerEmail: 'khaled@example.com',
  ownerPassword: 'Str0ng!Passw0rd',
  officialEmail: 'info@example.com',
  address: '12 Street, New Cairo',
  legalName: 'Palm Crest Developments',
  commercialRegisterNo: 'CR-104892',
  taxCardNo: '482-910-334',
  phoneNumber: '+20 100 554 2190',
  hasGoeic: false,
  goeicRegistryNo: '',
};

function errorsFor(change: Partial<ApplicationForm>, goeicRequired = false) {
  const result = applicationSchema(goeicRequired).safeParse({ ...valid, ...change });
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]),
  );
}

describe('application form', () => {
  it('accepts a complete application', () => expect(errorsFor({})).toEqual({}));

  it.each(['Sh0rt!a', 'alllower1!aa', 'ALLUPPER1!AA', 'NoDigits!!aa', 'NoSymbol12aa'])(
    'rejects the weak password %s',
    (ownerPassword) => expect(errorsFor({ ownerPassword })).toEqual({ ownerPassword: 'passwordWeak' }),
  );

  it('reports blanks as required and malformed values by kind', () => {
    expect(errorsFor({ legalName: '   ', ownerEmail: '', officialEmail: 'info@', phoneNumber: 'call me' })).toEqual({
      legalName: 'required',
      ownerEmail: 'required',
      officialEmail: 'email',
      phoneNumber: 'phone',
    });
  });

  it('asks for the GOEIC number only when it applies', () => {
    const error = { goeicRegistryNo: 'required' };
    expect(errorsFor({ hasGoeic: true })).toEqual(error);
    expect(errorsFor({}, true)).toEqual(error);
    expect(errorsFor({ hasGoeic: true, goeicRegistryNo: 'G-77' })).toEqual({});
  });

  it('reports a missing GOEIC number together with other errors', () => {
    expect(errorsFor({ legalName: '', hasGoeic: true })).toEqual({
      legalName: 'required',
      goeicRegistryNo: 'required',
    });
  });
});

describe('documents', () => {
  const requirement: DocumentRequirement = {
    id: '1',
    countryCode: 'EG',
    companyType: 1,
    descriptionAr: '',
    descriptionEn: '',
    isActive: true,
    displayOrder: 1,
    documentCode: 'TAX_CARD',
    displayNameAr: 'البطاقة الضريبية',
    displayNameEn: 'Tax Card',
    isRequired: true,
    allowedMimeTypes: 'application/pdf, image/jpeg',
    maxFileSizeBytes: 10,
  };
  const file = (bytes: number, type = 'application/pdf') =>
    new File(['x'.repeat(bytes)], 'tax.pdf', { type });

  it('accepts a file at the size limit and rejects one byte more, empty files and other types', () => {
    expect(checkFile(file(10), requirement).file).toBeDefined();
    expect(checkFile(file(11), requirement)).toEqual({ error: 'size' });
    expect(checkFile(file(0), requirement)).toEqual({ error: 'size' });
    expect(checkFile(file(5, 'image/gif'), requirement)).toEqual({ error: 'type' });
  });

  it('flags only required documents without a file, and keeps a more specific error', () => {
    const optional = { ...requirement, documentCode: 'EXTRA', isRequired: false };
    expect(flagMissing([requirement, optional], {})).toEqual({ TAX_CARD: { error: 'missing' } });
    expect(flagMissing([requirement], { TAX_CARD: { error: 'size' } })).toEqual({
      TAX_CARD: { error: 'size' },
    });
    expect(flagMissing([requirement], { TAX_CARD: { file: file(5) } })).toEqual({});
  });

  it('shows readable format names', () =>
    expect(formatNames('application/pdf,image/jpeg')).toBe('PDF, JPG'));
});
