import { api, query } from './client';
import type { MasterPlan, UnitDrawing } from './floorPlan';
import type { UnitExtras } from './unitExtras';

export const SavedTargetKind = { Project: 1, Unit: 2 } as const;
export type SavedTargetKindValue = (typeof SavedTargetKind)[keyof typeof SavedTargetKind];

export const SponsoredTargetType = { Project: 1, Offer: 2 } as const;
export const SponsoredCampaignStatus = { Draft: 1, Scheduled: 2, Active: 3, Paused: 4, Ended: 5 } as const;

export interface PagedList<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface MarketplaceAssetItem {
  id: string;
  role: number;
  fileName: string;
  contentType: string;
  url: string;
}

export interface MarketplaceOfferItem {
  id: string;
  developerId: string;
  developerName: string;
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
}

export interface MarketplaceUnitTypeSummary {
  unitType: number;
  bedrooms: number | null;
  minAreaSqm: number;
  maxAreaSqm: number;
  fromPrice: number;
  currencyCode: string;
}

export interface MarketplaceProjectCard {
  id: string;
  developerId: string;
  developerName: string;
  name: string;
  type: number;
  city: string;
  district: string;
  coverImageUrl: string | null;
  deliveryDate: string | null;
  downPaymentPercent: number | null;
  installmentYears: number | null;
  visibilityMode: number;
  earlyAccessEndsAtUtc: string | null;
  isPrivateVipAccess: boolean;
  isEarlyAccessActive: boolean;
  isSummaryOnly: boolean;
  fromPrice: number | null;
  currencyCode: string;
  /** Strictly null for SummaryOnly projects so exact inventory count is never leaked. */
  availableUnitsCount: number | null;
  activeOfferCount: number;
  updatedAtUtc: string;
}

export interface MarketplaceUnitCard {
  id: string;
  developerId: string;
  developerName: string;
  projectId: string;
  projectName: string;
  projectType: number;
  city: string;
  district: string;
  code: string;
  unitType: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  view: string | null;
  finishing: string | null;
  price: number;
  currencyCode: string;
  downPayment: number | null;
  status: number;
  visibilityMode: number;
  earlyAccessEndsAtUtc: string | null;
  isPrivateVipAccess: boolean;
  isEarlyAccessActive: boolean;
  hasActiveOffer: boolean;
  updatedAtUtc: string;
  coverImageUrl: string | null;
  /** What the reader's own company earns. Empty when no rule covers the unit, or the reader may not see it. */
  commission?: MarketplaceUnitCommission | null;
}

export interface MarketplaceUnitCommission {
  /** Null for a fixed amount. */
  ratePercent: number | null;
  amount: number;
  bonusAmount: number;
}

export interface MarketplaceProjectDetail {
  summary: MarketplaceProjectCard;
  description: string | null;
  facilities: string | null;
  developerAbout: string | null;
  developerWebsite: string | null;
  developerPhone: string | null;
  developerEmail: string | null;
  assets: MarketplaceAssetItem[];
  offers: MarketplaceOfferItem[];
  units: MarketplaceUnitCard[];
  summaryOnlyModels: MarketplaceUnitTypeSummary[];
}

export interface MarketplaceUnitDetail {
  summary: MarketplaceUnitCard;
  description: string | null;
  projectDeliveryDate: string | null;
  projectDownPaymentPercent: number | null;
  /** The years of the unit itself, or of its project when the unit has none. */
  projectInstallmentYears: number | null;
  assets: MarketplaceAssetItem[];
  offers: MarketplaceOfferItem[];
  extras?: UnitExtras | null;
  drawing?: UnitDrawing | null;
  masterPlan?: MasterPlan | null;
}

export interface MarketplaceUnitShareCard {
  developerName: string;
  projectName: string;
  city: string;
  district: string;
  unitType: number;
  areaSqm: number;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: string | null;
  view: string | null;
  finishing: string | null;
  price: number;
  currencyCode: string;
  downPayment: number | null;
  installmentYears: number | null;
  deliveryDate: string | null;
  coverImageUrl: string | null;
  shareTextAr: string;
  shareTextEn: string;
}

export interface MarketplaceDeveloperCard {
  id: string;
  name: string;
  countryCode: string;
  about: string | null;
  website: string | null;
  logoUrl: string | null;
  visibleProjectsCount: number;
  activeOffersCount: number;
}

export interface MarketplaceDeveloperProfile {
  id: string;
  name: string;
  countryCode: string;
  about: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  projects: MarketplaceProjectCard[];
  recentPosts: MarketplaceFeedPost[];
  activeOffers: MarketplaceOfferItem[];
}

export interface MarketplaceFeedPost {
  id: string;
  developerId: string;
  developerName: string;
  projectId: string | null;
  projectName: string | null;
  unitId: string | null;
  title: string;
  body: string;
  postType: number;
  visibilityMode: number;
  earlyAccessEndsAtUtc: string | null;
  publishedAtUtc: string;
  assets: MarketplaceAssetItem[];
}

export interface MarketplaceFeedItem {
  post: MarketplaceFeedPost;
  communityIds: string[];
  isPinned: boolean;
}

export interface CommunityDto {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  coverImageUrl: string | null;
  postingRules: string | null;
  isActive: boolean;
  isArchived: boolean;
  displayOrder: number;
  postsCount: number;
}

export interface CommunityDetailDto {
  community: CommunityDto;
  pinnedPosts: MarketplaceFeedItem[];
  feed: PagedList<MarketplaceFeedItem>;
}

export interface SponsoredSlotDto {
  campaignId: string;
  targetType: number;
  badgeLabelEn: string;
  badgeLabelAr: string;
  endsAtUtc: string;
  project: MarketplaceProjectCard;
}

export interface MarketplaceOverviewResponse {
  isPlatformVip: boolean;
  totalApprovedDevelopers: number;
  visibleProjectsCount: number;
  activeOffersCount: number;
  savedItemsCount: number;
  featuredSlots: SponsoredSlotDto[];
  communities: CommunityDto[];
  latestOffers: MarketplaceOfferItem[];
  latestProjects: MarketplaceProjectCard[];
}

export interface SavedCatalogResponse {
  projects: MarketplaceProjectCard[];
  units: MarketplaceUnitCard[];
}

export interface ProjectSearchParams {
  search?: string;
  developerId?: string;
  city?: string;
  district?: string;
  projectType?: number;
  minPrice?: number;
  maxPrice?: number;
  hasOffersOnly?: boolean;
  earlyAccessOnly?: boolean;
  sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'name';
  page?: number;
  pageSize?: number;
}

export interface UnitSearchParams {
  search?: string;
  developerId?: string;
  projectId?: string;
  city?: string;
  district?: string;
  projectType?: number;
  unitType?: number;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  bedrooms?: number;
  status?: number;
  hasOffersOnly?: boolean;
  earlyAccessOnly?: boolean;
  sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'area_desc';
  page?: number;
  pageSize?: number;
}

export interface SaveCommunityInput {
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  coverImageUrl?: string | null;
  postingRules?: string | null;
  displayOrder: number;
  isActive?: boolean;
}

export const marketplace = {
  overview: () => api.get<MarketplaceOverviewResponse>('/marketplace/overview'),
  developers: (params: { search?: string; page?: number; pageSize?: number } = {}) =>
    api.get<PagedList<MarketplaceDeveloperCard>>(`/marketplace/developers${query({ ...params })}`),
  developer: (developerId: string) => api.get<MarketplaceDeveloperProfile>(`/marketplace/developers/${developerId}`),
  projects: (params: ProjectSearchParams = {}) =>
    api.get<PagedList<MarketplaceProjectCard>>(`/marketplace/projects${query({ ...params })}`),
  project: (projectId: string) => api.get<MarketplaceProjectDetail>(`/marketplace/projects/${projectId}`),
  units: (params: UnitSearchParams = {}) =>
    api.get<PagedList<MarketplaceUnitCard>>(`/marketplace/units${query({ ...params })}`),
  unit: (unitId: string) => api.get<MarketplaceUnitDetail>(`/marketplace/units/${unitId}`),
  shareCard: (unitId: string) => api.get<MarketplaceUnitShareCard>(`/marketplace/units/${unitId}/share-card`),
  offers: (params: { developerId?: string; projectId?: string; page?: number; pageSize?: number } = {}) =>
    api.get<PagedList<MarketplaceOfferItem>>(`/marketplace/offers${query({ ...params })}`),
  communities: () => api.get<CommunityDto[]>('/marketplace/communities'),
  community: (slug: string, page = 1, pageSize = 20) =>
    api.get<CommunityDetailDto>(`/marketplace/communities/${encodeURIComponent(slug)}${query({ page, pageSize })}`),
  feed: (params: { communityId?: string; developerId?: string; postType?: number; page?: number; pageSize?: number } = {}) =>
    api.get<PagedList<MarketplaceFeedItem>>(`/marketplace/feed${query({ ...params })}`),
  saved: () => api.get<SavedCatalogResponse>('/marketplace/saved'),
  save: (targetKind: SavedTargetKindValue, targetId: string) => api.post('/marketplace/saved', { targetKind, targetId }),
  unsave: (targetKind: SavedTargetKindValue, targetId: string) => api.delete(`/marketplace/saved/${targetKind}/${targetId}`),
  recordImpression: (campaignId: string) => api.post(`/marketplace/sponsored/${campaignId}/impression`),
  recordClick: (campaignId: string) => api.post(`/marketplace/sponsored/${campaignId}/click`),
};

export const adminCommunities = {
  list: () => api.get<CommunityDto[]>('/admin/communities'),
  create: (body: SaveCommunityInput) => api.post<CommunityDto>('/admin/communities', body),
  update: (id: string, body: SaveCommunityInput) => api.put<CommunityDto>(`/admin/communities/${id}`, body),
  archive: (id: string) => api.delete(`/admin/communities/${id}`),
  pinPost: (communityId: string, postId: string, isPinned: boolean, pinnedUntilUtc?: string | null) =>
    api.post(`/admin/communities/${communityId}/posts/${postId}/pin`, { isPinned, pinnedUntilUtc: pinnedUntilUtc ?? null }),
};

export const developerCommunities = {
  list: () => api.get<CommunityDto[]>('/developer/communities'),
  assignPost: (postId: string, communityIds: string[]) =>
    api.put(`/developer/posts/${postId}/communities`, { communityIds }),
};

export interface DeveloperCampaign {
  id: string;
  projectId: string;
  projectName: string | null;
  status: number;
  startsAtUtc: string;
  endsAtUtc: string;
  totalImpressions: number;
  totalClicks: number;
  includedPushes: number;
  includesPinnedPost: boolean;
  paymentTransactionId: string | null;
  dailySeries: { dateUtc: string; impressions: number; clicks: number; ctrPercent: number }[];
}

export interface DeveloperReach {
  followingCompanies: number;
  followingBrokers: number;
  /** Brokers of approved companies: everyone an advert can reach. */
  reachableBrokers: number;
}

export const developerAds = {
  campaigns: () => api.get<DeveloperCampaign[]>('/developer/campaigns'),
  reach: () => api.get<DeveloperReach>('/developer/reach'),
};
