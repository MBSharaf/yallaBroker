import { api, ApiError, query, resolveUrl } from './client';
import type { UploadFile } from './onboarding';
import { UNIT_EXTRA_FIELDS, type UnitExtras } from './unitExtras';

export const ProjectType = { Residential: 1, Commercial: 2, Administrative: 3, Medical: 4, Coastal: 5, MixedUse: 6 } as const;
export const ProjectStatus = { Draft: 1, Published: 2, Archived: 3 } as const;
export const UnitStatus = { Available: 1, Reserved: 2, Sold: 3, Suspended: 4 } as const;
export const VisibilityMode = { Public: 1, SummaryOnly: 2, MyVipPartnersOnly: 3, PlatformVipEarlyAccess: 4 } as const;
export const ImportStatus = { PreviewReady: 2, Committed: 3, Cancelled: 5 } as const;
export const ImportRowKind = { New: 1, Changed: 2, Unchanged: 3, Error: 4 } as const;
export const CatalogAssetOwnerKind = { CompanyProfile: 1, Project: 2, Unit: 3, Post: 4 } as const;
export const CatalogAssetRole = { Logo: 1, Cover: 2, GalleryImage: 3, BrochurePdf: 4, Document: 5, FloorPlan: 6, PostMedia: 7 } as const;
export const PostType = {
  NewProject: 1, NewUnit: 2, PriceUpdate: 3, SpecialOffer: 4,
  ProjectUpdate: 5, CompanyNews: 6, MarketingPost: 7, GeneralAnnouncement: 8,
} as const;
export const PostStatus = { Draft: 1, Published: 2, Scheduled: 3, Archived: 4 } as const;
export const VisibilityTargetKind = { Project: 1, Unit: 2 } as const;

export interface DeveloperProfile {
  companyName: string;
  about: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
}

export interface RecentChange {
  unitCode: string;
  projectName: string;
  changedAtUtc: string;
  oldPrice: number | null;
  newPrice: number | null;
  oldStatus: number | null;
  newStatus: number | null;
}

export interface DeveloperOverview {
  projects: number;
  publishedProjects: number;
  units: { available: number; reserved: number; sold: number; suspended: number };
  availableValue: number;
  earlyAccessItems: number;
  vipPartners: number;
  recentChanges: RecentChange[];
  activeAiConversations?: number;
  waitingForHumanConversations?: number;
  humanActiveConversations?: number;
  newConversations24h?: number;
  totalLeads?: number;
  pendingLeads?: number;
  activeLeads?: number;
  totalDeals?: number;
  completedDeals?: number;
}

export interface ProjectInput {
  name: string;
  type: number;
  city: string;
  district: string;
  description: string | null;
  facilities: string | null;
  /** YYYY-MM-DD */
  deliveryDate: string | null;
  downPaymentPercent: number | null;
  installmentYears: number | null;
}

interface Visibility {
  visibilityMode: number;
  earlyAccessEndsAtUtc: string | null;
}

export interface Project extends ProjectInput, Visibility {
  id: string;
  status: number;
  unitCount: number;
  availableCount: number;
  fromPrice: number | null;
  rowVersion: string;
  /** The uploaded cover, or null when the company uploaded no picture. */
  coverImageUrl: string | null;
  /** Why the platform team took the project off the market. */
  hiddenReason?: string | null;
}

export interface UnitInput {
  code: string;
  type: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  view: string | null;
  finishing: string | null;
  downPayment: number | null;
  description: string | null;
  /** Empty when the unit follows its project. */
  installmentYears?: number | null;
  /** What a brokerage earns. Empty when the commission rules of the company decide. */
  commissionPercent?: number | null;
  /** Left out, the server keeps what the unit has. */
  extras?: UnitExtras | null;
}

export interface Unit extends UnitInput, Visibility {
  id: string;
  projectId: string;
  projectName: string;
  price: number;
  status: number;
  /** Sent back with every change, so that nobody overwrites a colleague's newer one. */
  rowVersion: string;
  coverImageUrl: string | null;
}

export interface UnitHistory {
  prices: { oldPrice: number; newPrice: number; source: number; changedAtUtc: string }[];
  statuses: { oldStatus: number; newStatus: number; source: number; changedAtUtc: string }[];
}

export interface Brokerage {
  id: string;
  name: string;
  isPlatformVip: boolean;
}

export interface VipPartner {
  brokerageId: string;
  name: string;
  isPlatformVip: boolean;
  addedAtUtc: string;
}

export interface ImportRow {
  rowNumber: number;
  kind: number;
  code: string | null;
  changes: { field: string; old: string | null; new: string | null }[];
  reopensUnit: boolean;
  errorCode: string | null;
}

export interface PriceSheetImport {
  id: string;
  projectId: string;
  fileName: string;
  status: number;
  headers: string[];
  mapping: Record<string, string>;
  newCount: number;
  changedCount: number;
  unchangedCount: number;
  errorCount: number;
  missingFromFileCount: number;
  rows: ImportRow[];
  /** Whether the AI recognized columns that our own dictionary did not know. */
  readByAi?: boolean;
}

export interface PublicProject {
  name: string;
  developerName: string;
  type: number;
  city: string;
  district: string;
  fromPrice: number | null;
  description?: string | null;
  facilities?: string | null;
  deliveryDate?: string | null;
  downPaymentPercent?: number | null;
  installmentYears?: number | null;
  photos?: string[] | null;
  /** Empty when the developer shows a summary only. */
  units?: PublicUnitCard[] | null;
}

export interface PublicUnitCard {
  id: string;
  type: number;
  areaSqm: number;
  bedrooms: number | null;
  floor: string | null;
  price: number;
  currencyCode: string;
  coverUrl: string | null;
}

/** What anyone with the link may see. The code and the commission are for registered brokerages. */
export interface PublicUnit {
  id: string;
  projectId: string;
  projectName: string;
  developerName: string;
  city: string;
  district: string;
  type: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  view: string | null;
  finishing: string | null;
  description: string | null;
  price: number;
  currencyCode: string;
  downPayment: number | null;
  installmentYears: number | null;
  deliveryDate: string | null;
  status: number;
  photos: string[];
}

export interface BulkUpdateUnitsInput {
  unitIds: string[];
  pricePercentDelta?: number | null;
  priceFixedDelta?: number | null;
  status?: number | null;
  visibilityMode?: number | null;
  durationHours?: number | null;
  allowReopenSold?: boolean;
}

export interface CatalogAsset {
  id: string;
  ownerKind: number;
  ownerId: string;
  role: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sortOrder: number;
  signedUrl: string;
  createdAtUtc: string;
}

export interface PostInput {
  title: string;
  body: string;
  type: number;
  projectId?: string | null;
  unitId?: string | null;
}

export interface Post extends Visibility {
  id: string;
  title: string;
  body: string;
  type: number;
  status: number;
  projectId: string | null;
  projectName: string | null;
  unitId: string | null;
  unitCode: string | null;
  scheduledForUtc: string | null;
  publishedAtUtc: string | null;
  createdAtUtc: string;
  rowVersion: string;
}

export interface OfferInput {
  projectId: string;
  unitId?: string | null;
  title: string;
  description?: string | null;
  discountPercent?: number | null;
  discountAmount?: number | null;
  offerPrice?: number | null;
  startsAtUtc: string;
  endsAtUtc?: string | null;
}

export interface UnitOffer {
  id: string;
  projectId: string;
  projectName: string;
  unitId: string | null;
  unitCode: string | null;
  title: string;
  description: string | null;
  discountPercent: number | null;
  discountAmount: number | null;
  offerPrice: number | null;
  startsAtUtc: string;
  endsAtUtc: string | null;
  isActive: boolean;
  createdAtUtc: string;
}

export interface VisibilityGrant {
  id: string;
  targetKind: number;
  targetId: string;
  brokerageId: string;
  brokerageName: string;
  isPlatformVip: boolean;
  grantedAtUtc: string;
}

/** The fields a price sheet can fill, in the order the mapping form shows them. */
export const IMPORT_FIELDS = [
  'code', 'price', 'status', 'type', 'areaSqm', 'downPayment', 'installmentYears', 'bedrooms', 'bathrooms', 'floor', 'view', 'finishing', 'commission', 'photos',
  ...UNIT_EXTRA_FIELDS,
] as const;
export const PRICE_SHEET_TYPES = ['.xlsx', '.csv'];

const DEV = '/developer';
const project = (id: string) => `${DEV}/projects/${id}`;
const unit = (id: string) => `${DEV}/units/${id}`;
const sheet = (id: string) => `${DEV}/price-sheet-imports/${id}`;

export const catalog = {
  overview: () => api.get<DeveloperOverview>(`${DEV}/overview`),
  profile: () => api.get<DeveloperProfile>(`${DEV}/profile`),
  saveProfile: (profile: Omit<DeveloperProfile, 'companyName'>) => api.put<DeveloperProfile>(`${DEV}/profile`, profile),

  projects: () => api.get<Project[]>(`${DEV}/projects`),
  project: (id: string) => api.get<Project>(project(id)),
  createProject: (input: ProjectInput) => api.post<Project>(`${DEV}/projects`, input),
  updateProject: (id: string, input: ProjectInput, rowVersion: string) => api.put<Project>(project(id), { ...input, rowVersion }),
  deleteProject: (id: string) => api.delete(project(id)),
  setProjectStatus: (id: string, status: number) => api.post<Project>(`${project(id)}/status`, { status }),
  setProjectVisibility: (id: string, mode: number, durationHours?: number) =>
    api.patch<Project>(`${project(id)}/visibility`, { mode, durationHours }),

  units: (filter: { projectId?: string; status?: number; search?: string; page?: number; pageSize?: number }) =>
    api.get<{ items: Unit[]; page: number; pageSize: number; totalCount: number }>(`${DEV}/units${query(filter)}`),
  unit: (id: string) => api.get<Unit>(unit(id)),
  createUnit: (projectId: string, input: UnitInput, price: number) => api.post<Unit>(`${DEV}/units`, { ...input, projectId, price }),
  updateUnit: (current: Unit, input: UnitInput) => api.put<Unit>(unit(current.id), { ...input, rowVersion: current.rowVersion }),
  deleteUnit: (id: string) => api.delete(unit(id)),
  setPrice: (current: Unit, price: number) => api.patch<Unit>(`${unit(current.id)}/price`, { price, rowVersion: current.rowVersion }),
  setUnitStatus: (current: Unit, status: number) =>
    api.patch<Unit>(`${unit(current.id)}/status`, { status, rowVersion: current.rowVersion }),
  setUnitVisibility: (id: string, mode: number, durationHours?: number) =>
    api.patch<Unit>(`${unit(id)}/visibility`, { mode, durationHours }),
  unitHistory: (id: string) => api.get<UnitHistory>(`${unit(id)}/history`),

  uploadPriceSheet: (projectId: string, file: UploadFile) => api.upload<PriceSheetImport>(`${project(projectId)}/price-sheet-imports`, file),
  remapImport: (id: string, mapping: Record<string, string>) => api.put<PriceSheetImport>(`${sheet(id)}/mapping`, mapping),
  confirmImport: (id: string, skipErrors: boolean) => api.post<PriceSheetImport>(`${sheet(id)}/confirm`, { skipErrors }),
  cancelImport: (id: string) => api.delete(sheet(id)),

  partners: () => api.get<VipPartner[]>(`${DEV}/vip-partners`),
  searchBrokerages: (name: string) => api.get<Brokerage[]>(`${DEV}/vip-partners/search${query({ name })}`),
  addPartner: (brokerageId: string) => api.post(`${DEV}/vip-partners`, { brokerageId }),
  removePartner: (brokerageId: string) => api.delete(`${DEV}/vip-partners/${brokerageId}`),

  whatsApp: (projectId: string, language: string, unitId?: string) =>
    api.post<{ text: string; link: string }>(`${DEV}/whatsapp-broadcast/generate`, { projectId, language, unitId }),
  publicUnit: (id: string) => api.get<PublicUnit>(`/public/units/${id}`),
  publicProject: (id: string) => api.get<PublicProject>(`/public/projects/${id}`),

  bulkUpdateUnits: (input: BulkUpdateUnitsInput) =>
    api.post<{ updatedCount: number; unitIds: string[] }>(`${DEV}/units/bulk-update`, input),

  assets: (ownerKind: number, ownerId: string) =>
    api.get<CatalogAsset[]>(`${DEV}/assets${query({ ownerKind, ownerId })}`),
  presignAsset: (input: { ownerKind: number; ownerId: string; role: number; fileName: string; contentType: string; sizeBytes: number }) =>
    api.post<{ storageKey: string; uploadUrl: string; method: string; expiresAtUtc: string; requiredHeaders: Record<string, string> }>(`${DEV}/assets/presign`, input),
  attachAsset: (input: { ownerKind: number; ownerId: string; role: number; fileName: string; storageKey: string; contentType: string; sizeBytes: number; sortOrder?: number }) =>
    api.post<CatalogAsset>(`${DEV}/assets`, input),
  async uploadAsset(ownerKind: number, ownerId: string, role: number, file: UploadFile): Promise<CatalogAsset> {
    const contentType = file.type || 'application/octet-stream';
    const presigned = await catalog.presignAsset({
      ownerKind,
      ownerId,
      role,
      fileName: file.name,
      contentType,
      sizeBytes: file.size,
    });
    const stored = await fetch(resolveUrl(presigned.uploadUrl), {
      method: presigned.method,
      headers: presigned.requiredHeaders,
      body: file.body,
    }).catch(() => {
      throw new ApiError('NETWORK');
    });
    if (!stored.ok) throw new ApiError('STORAGE_REJECTED', stored.status);
    return catalog.attachAsset({
      ownerKind,
      ownerId,
      role,
      fileName: file.name,
      storageKey: presigned.storageKey,
      contentType,
      sizeBytes: file.size,
    });
  },
  deleteAsset: (id: string) => api.delete(`${DEV}/assets/${id}`),

  posts: (filter: { status?: number; projectId?: string } = {}) =>
    api.get<Post[]>(`${DEV}/posts${query(filter)}`),
  createPost: (input: PostInput) => api.post<Post>(`${DEV}/posts`, input),
  updatePost: (id: string, input: PostInput, rowVersion?: string) => api.put<Post>(`${DEV}/posts/${id}`, { ...input, rowVersion }),
  setPostStatus: (id: string, status: number, scheduledForUtc?: string | null) =>
    api.post<Post>(`${DEV}/posts/${id}/status`, { status, scheduledForUtc }),
  setPostVisibility: (id: string, mode: number, durationHours?: number) =>
    api.patch<Post>(`${DEV}/posts/${id}/visibility`, { mode, durationHours }),
  deletePost: (id: string) => api.delete(`${DEV}/posts/${id}`),

  offers: (filter: { projectId?: string; unitId?: string } = {}) =>
    api.get<UnitOffer[]>(`${DEV}/offers${query(filter)}`),
  createOffer: (input: OfferInput) => api.post<UnitOffer>(`${DEV}/offers`, input),
  updateOffer: (id: string, input: OfferInput) => api.put<UnitOffer>(`${DEV}/offers/${id}`, input),
  stopOffer: (id: string) => api.post<UnitOffer>(`${DEV}/offers/${id}/stop`),
  deleteOffer: (id: string) => api.delete(`${DEV}/offers/${id}`),

  visibilityGrants: (targetKind: number, targetId: string) =>
    api.get<VisibilityGrant[]>(`${DEV}/visibility-grants${query({ targetKind, targetId })}`),
  addVisibilityGrant: (targetKind: number, targetId: string, brokerageId: string) =>
    api.post<VisibilityGrant>(`${DEV}/visibility-grants`, { targetKind, targetId, brokerageId }),
  removeVisibilityGrant: (id: string) => api.delete(`${DEV}/visibility-grants/${id}`),
};
