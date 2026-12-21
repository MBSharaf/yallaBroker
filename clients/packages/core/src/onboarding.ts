import { CompanyType } from './auth';
import { api, ApiError, resolveUrl } from './client';

export type CompanyRole = 'developer' | 'brokerage';

const COMPANY_TYPE: Record<CompanyRole, number> = {
  developer: CompanyType.Developer,
  brokerage: CompanyType.Brokerage,
};
const COUNTRY = 'EG';

export const GOEIC_DOCUMENT = 'GOEIC_REGISTRY_CERT';

export interface DocumentRequirement {
  id: string;
  countryCode: string;
  companyType: number;
  documentCode: string;
  displayNameAr: string;
  displayNameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  isRequired: boolean;
  isActive: boolean;
  displayOrder: number;
  /** Comma-separated. */
  allowedMimeTypes: string;
  maxFileSizeBytes: number;
}

export interface UploadedDocument {
  id: string;
  documentCode: string;
  originalFileName: string;
  contentType: string;
  fileSizeBytes: number;
  verificationStatus: number;
  uploadedAtUtc: string;
  signedDownloadUrl: string | null;
}

export interface CompanyApplication {
  role: CompanyRole;
  legalName: string;
  commercialRegisterNo: string;
  taxCardNo: string;
  goeicRegistryNo: string | null;
  officialEmail: string;
  phoneNumber: string;
  address: string;
  ownerFullName: string;
  ownerEmail: string;
  ownerPassword: string;
}

export interface CompanyDetails {
  legalName: string;
  commercialRegisterNo: string;
  taxCardNo: string;
  goeicRegistryNo: string | null;
  phoneNumber: string;
  address: string;
  contactPersonName: string;
}

export interface ApplicationStatus extends CompanyDetails {
  companyId: string;
  companyName: string;
  companyType: number;
  status: number;
  officialEmail: string;
  rejectionReason: string | null;
  allowResubmission: boolean;
  requirements: DocumentRequirement[];
  uploadedDocuments: UploadedDocument[];
  missingRequiredDocumentCodes: string[];
}

interface PresignedUpload {
  storageKey: string;
  uploadUrl: string;
  httpMethod: string;
  requiredHeaders: Record<string, string>;
}

/** The parts of a browser File that an upload needs. A picked mobile file fits it too. */
export interface UploadFile {
  name: string;
  type: string;
  size: number;
  /** Where the file lies on a phone. React Native sends form files by address. */
  uri?: string;
  /** What fetch() sends: the File itself on the web, a Blob on mobile. */
  body: Blob;
}

export const onboarding = {
  requirements: (role: CompanyRole) =>
    api.get<DocumentRequirement[]>(
      `/onboarding/document-requirements?country=${COUNTRY}&companyType=${COMPANY_TYPE[role]}`,
    ),

  async register({ role, legalName, ownerFullName, ...rest }: CompanyApplication) {
    const { companyId } = await api.post<{ companyId: string }>('/onboarding/companies/register', {
      ...rest,
      companyType: COMPANY_TYPE[role],
      countryCode: COUNTRY,
      // The form asks once: the legal name is also the display name, the owner is also the contact.
      companyName: legalName,
      legalName,
      ownerFullName,
      contactPersonName: ownerFullName,
    });
    return companyId;
  },

  status: () => api.get<ApplicationStatus>('/onboarding/companies/me/status'),

  resubmit: (details: CompanyDetails) =>
    api.put<ApplicationStatus>('/onboarding/companies/me/resubmit', {
      ...details,
      companyName: details.legalName,
    }),

  async uploadDocument(companyId: string, documentCode: string, file: UploadFile) {
    const documents = `/onboarding/companies/${companyId}/documents`;
    const upload = await api.post<PresignedUpload>(`${documents}/presign`, {
      documentCode,
      fileName: file.name,
      contentType: file.type,
      fileSizeBytes: file.size,
    });

    const stored = await fetch(resolveUrl(upload.uploadUrl), {
      method: upload.httpMethod,
      headers: upload.requiredHeaders,
      body: file.body,
    }).catch(() => {
      throw new ApiError('NETWORK');
    });
    if (!stored.ok) throw new ApiError('STORAGE_REJECTED', stored.status);

    await api.post(documents, {
      documentCode,
      originalFileName: file.name,
      storageKey: upload.storageKey,
      contentType: file.type,
      fileSizeBytes: file.size,
    });
  },
};
