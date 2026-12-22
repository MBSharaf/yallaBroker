import { ProjectStatus, SavedTargetKind, UnitStatus, VisibilityMode, type CommunityDto } from '@yallabroker/core';
import {
  PINTEREST_ARCHITECTURE,
  resolveProjectGallery,
  resolveProjectPhoto,
  resolveUnitPhoto,
} from '../spatial/demoMedia';
import type { DemoState } from './demoData';

const DEMO_COMMUNITIES: CommunityDto[] = [
  {
    id: 'comm-1',
    slug: 'new-capital',
    nameEn: 'New Capital',
    nameAr: 'العاصمة الإدارية الجديدة',
    descriptionEn: 'New Capital launches',
    descriptionAr: 'إطلاقات العاصمة الإدارية',
    coverImageUrl: PINTEREST_ARCHITECTURE.hubCurvedAtrium,
    postingRules: null,
    isActive: true,
    isArchived: false,
    displayOrder: 1,
    postsCount: 2,
  },
  {
    id: 'comm-2',
    slug: 'new-cairo',
    nameEn: 'New Cairo',
    nameAr: 'القاهرة الجديدة',
    descriptionEn: 'Fifth Settlement & Mostakbal City',
    descriptionAr: 'التجمع الخامس ومدينة المستقبل',
    coverImageUrl: PINTEREST_ARCHITECTURE.compoundWarmLouvers,
    postingRules: null,
    isActive: true,
    isArchived: false,
    displayOrder: 2,
    postsCount: 1,
  },
  {
    id: 'comm-3',
    slug: 'north-coast',
    nameEn: 'North Coast',
    nameAr: 'الساحل الشمالي',
    descriptionEn: 'Ras El Hekma & coastal launches',
    descriptionAr: 'رأس الحكمة ومشروعات الساحل الشمالي',
    coverImageUrl: PINTEREST_ARCHITECTURE.coastalInfinitySea,
    postingRules: null,
    isActive: true,
    isArchived: false,
    displayOrder: 3,
    postsCount: 1,
  },
];

const savedProjects = new Set<string>();
const savedUnits = new Set<string>();

const json = (data: unknown, status = 200) =>
  new Response(data === undefined ? null : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export function handleDemoMarketplace(method: string, path: string, url: URL, state: DemoState, body: Record<string, unknown>): Response | null {
  const pubProjects = state.projects.filter((p) => p.status === ProjectStatus.Published);
  const toProjectCard = (p: (typeof pubProjects)[number]) => ({
    id: p.id, developerId: 'dev-demo', developerName: state.profile.companyName, name: p.name, type: p.type,
    city: p.city, district: p.district, coverImageUrl: resolveProjectPhoto(p.id, p.type), deliveryDate: p.deliveryDate,
    downPaymentPercent: p.downPaymentPercent, installmentYears: p.installmentYears,
    visibilityMode: p.visibilityMode, earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc,
    isPrivateVipAccess: p.visibilityMode === VisibilityMode.MyVipPartnersOnly,
    isEarlyAccessActive: p.visibilityMode === VisibilityMode.PlatformVipEarlyAccess,
    isSummaryOnly: p.visibilityMode === VisibilityMode.SummaryOnly,
    fromPrice: p.fromPrice, currencyCode: 'EGP',
    availableUnitsCount: p.visibilityMode === VisibilityMode.SummaryOnly ? null : p.availableCount,
    activeOfferCount: state.offers.filter((o) => o.projectId === p.id && o.isActive).length,
    updatedAtUtc: new Date().toISOString(),
  });

  const visibleUnits = state.units.filter((u) => u.status !== UnitStatus.Suspended && u.visibilityMode !== VisibilityMode.SummaryOnly);
  const toUnitCard = (u: (typeof visibleUnits)[number]) => {
    const p = pubProjects.find((x) => x.id === u.projectId);
    return {
      id: u.id, developerId: 'dev-demo', developerName: state.profile.companyName, projectId: u.projectId,
      projectName: p?.name ?? '', projectType: p?.type ?? 1, city: p?.city ?? 'Cairo', district: p?.district ?? 'New Cairo',
      code: u.code, unitType: u.type, areaSqm: u.areaSqm, bedrooms: u.bedrooms, bathrooms: u.bathrooms,
      floor: u.floor, view: u.view, finishing: u.finishing, price: u.price, currencyCode: 'EGP',
      downPayment: u.downPayment, status: u.status, visibilityMode: u.visibilityMode,
      earlyAccessEndsAtUtc: u.earlyAccessEndsAtUtc, isPrivateVipAccess: u.visibilityMode === VisibilityMode.MyVipPartnersOnly,
      isEarlyAccessActive: u.visibilityMode === VisibilityMode.PlatformVipEarlyAccess, hasActiveOffer: false,
      updatedAtUtc: new Date().toISOString(), coverImageUrl: resolveUnitPhoto(u.id, u.projectId),
    };
  };

  if (path === '/marketplace/overview' && method === 'GET') {
    const cards = pubProjects.map(toProjectCard);
    return json({
      isPlatformVip: true, totalApprovedDevelopers: 1, visibleProjectsCount: cards.length,
      activeOffersCount: state.offers.filter((o) => o.isActive).length, savedItemsCount: savedProjects.size + savedUnits.size,
      featuredSlots: cards[0] ? [{ campaignId: 'camp-demo-1', targetType: 1, badgeLabelEn: 'Featured · New Launch', badgeLabelAr: 'مميز · إطلاق جديد', endsAtUtc: new Date(Date.now() + 86_400_000 * 7).toISOString(), project: cards[0] }] : [],
      communities: DEMO_COMMUNITIES, latestOffers: [], latestProjects: cards,
    });
  }

  if (path === '/marketplace/projects' && method === 'GET') {
    const q = (url.searchParams.get('search') ?? '').toLowerCase();
    const cards = pubProjects.map(toProjectCard).filter((p) => !q || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.district.toLowerCase().includes(q));
    return json({ items: cards, totalCount: cards.length, page: 1, pageSize: 20 });
  }

  const projectMatch = /^\/marketplace\/projects\/([^/]+)$/.exec(path);
  if (projectMatch && method === 'GET') {
    const p = pubProjects.find((x) => x.id === projectMatch[1]);
    if (!p) return json({ errorCode: 'TARGET_NOT_FOUND' }, 404);
    const gallery = resolveProjectGallery(p.id).map((urlItem, idx) => ({
      id: `${p.id}-gal-${idx}`,
      role: idx === 0 ? 2 : 3,
      fileName: `${p.name} — View ${idx + 1}.jpg`,
      contentType: 'image/jpeg',
      url: urlItem,
    }));
    return json({
      summary: toProjectCard(p), description: p.description, facilities: p.facilities,
      developerAbout: state.profile.about, developerWebsite: state.profile.website,
      developerPhone: state.profile.phone, developerEmail: state.profile.email,
      assets: gallery, offers: [],
      units: p.visibilityMode === VisibilityMode.SummaryOnly ? [] : visibleUnits.filter((u) => u.projectId === p.id).map(toUnitCard),
      summaryOnlyModels: p.visibilityMode === VisibilityMode.SummaryOnly ? [{ unitType: 1, bedrooms: 3, minAreaSqm: 155, maxAreaSqm: 210, fromPrice: p.fromPrice ?? 6_500_000, currencyCode: 'EGP' }] : [],
    });
  }

  if (path === '/marketplace/units' && method === 'GET') {
    const items = visibleUnits.map(toUnitCard);
    return json({ items, totalCount: items.length, page: 1, pageSize: 24 });
  }

  const shareMatch = /^\/marketplace\/units\/([^/]+)\/share-card$/.exec(path);
  if (shareMatch && method === 'GET') {
    const u = visibleUnits.find((x) => x.id === shareMatch[1]);
    if (!u) return json({ errorCode: 'TARGET_NOT_FOUND' }, 404);
    const p = pubProjects.find((x) => x.id === u.projectId);
    return json({
      developerName: state.profile.companyName, projectName: p?.name ?? '', city: p?.city ?? 'Cairo', district: p?.district ?? 'New Cairo',
      unitType: u.type, areaSqm: u.areaSqm, bedrooms: u.bedrooms, bathrooms: u.bathrooms, floor: u.floor, view: u.view, finishing: u.finishing,
      price: u.price, currencyCode: 'EGP', downPayment: u.downPayment, installmentYears: p?.installmentYears ?? 8, deliveryDate: p?.deliveryDate ?? null,
      coverImageUrl: resolveUnitPhoto(u.id, u.projectId),
      shareTextAr: `*${p?.name ?? ''}* — ${state.profile.companyName}\nالمساحة: ${u.areaSqm} م²\nالسعر: ${u.price.toLocaleString('en-US')} EGP`,
      shareTextEn: `${p?.name ?? ''} by ${state.profile.companyName}\nArea: ${u.areaSqm} sqm\nPrice: EGP ${u.price.toLocaleString('en-US')}`,
    });
  }

  if (path === '/marketplace/developers' && method === 'GET') {
    return json({
      items: [
        {
          id: 'dev-demo',
          name: state.profile.companyName,
          countryCode: 'EG',
          about: state.profile.about,
          website: state.profile.website,
          logoUrl: PINTEREST_ARCHITECTURE.villaGlassPavilion,
          visibleProjectsCount: pubProjects.length,
          activeOffersCount: state.offers.filter((o) => o.isActive).length,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    });
  }

  if (path.startsWith('/marketplace/developers/') && method === 'GET') {
    return json({
      id: 'dev-demo',
      name: state.profile.companyName,
      countryCode: 'EG',
      about: state.profile.about,
      website: state.profile.website,
      phone: state.profile.phone,
      email: state.profile.email,
      logoUrl: PINTEREST_ARCHITECTURE.villaGlassPavilion,
      coverUrl: PINTEREST_ARCHITECTURE.villaGoldenSunset,
      projects: pubProjects.map(toProjectCard),
      recentPosts: state.posts.map((p) => ({
        id: p.id,
        developerId: 'dev-demo',
        developerName: state.profile.companyName,
        projectId: p.projectId,
        projectName: p.projectName,
        unitId: p.unitId,
        title: p.title,
        body: p.body,
        postType: p.type,
        visibilityMode: p.visibilityMode,
        earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc,
        publishedAtUtc: p.publishedAtUtc ?? p.createdAtUtc,
        assets: p.projectId
          ? [
              {
                id: `${p.id}-img`,
                role: 7,
                fileName: `${p.title}.jpg`,
                contentType: 'image/jpeg',
                url: resolveProjectPhoto(p.projectId),
              },
            ]
          : [],
      })),
      activeOffers: [],
    });
  }

  if (path === '/marketplace/offers' && method === 'GET') {
    const items = state.offers.filter((o) => o.isActive).map((o) => ({
      id: o.id, developerId: 'dev-demo', developerName: state.profile.companyName, projectId: o.projectId, projectName: o.projectName,
      unitId: o.unitId, unitCode: o.unitCode, title: o.title, description: o.description,
      discountPercent: o.discountPercent, discountAmount: o.discountAmount, offerPrice: o.offerPrice,
      startsAtUtc: o.startsAtUtc, endsAtUtc: o.endsAtUtc,
    }));
    return json({ items, totalCount: items.length, page: 1, pageSize: 20 });
  }

  if ((path === '/marketplace/communities' || path === '/admin/communities') && method === 'GET') {
    return json(DEMO_COMMUNITIES);
  }

  if (path === '/marketplace/feed' && method === 'GET') {
    const items = state.posts.map((p, idx) => ({
      post: {
        id: p.id, developerId: 'dev-demo', developerName: state.profile.companyName, projectId: p.projectId, projectName: p.projectName,
        unitId: null, title: p.title, body: p.body, postType: p.type, visibilityMode: p.visibilityMode,
        earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc, publishedAtUtc: p.publishedAtUtc ?? p.createdAtUtc,
        assets: p.projectId
          ? [
              {
                id: `${p.id}-feed-img`,
                role: 7,
                fileName: `${p.title}.jpg`,
                contentType: 'image/jpeg',
                url: p.unitId ? resolveUnitPhoto(p.unitId, p.projectId) : resolveProjectPhoto(p.projectId),
              },
            ]
          : [],
      },
      communityIds: ['comm-1'],
      isPinned: idx === 0,
    }));
    return json({ items, totalCount: items.length, page: 1, pageSize: 20 });
  }

  if (path === '/marketplace/saved' && method === 'GET') {
    return json({
      projects: pubProjects.filter((p) => savedProjects.has(p.id)).map(toProjectCard),
      units: visibleUnits.filter((u) => savedUnits.has(u.id)).map(toUnitCard),
    });
  }

  if (path === '/marketplace/saved' && method === 'POST') {
    const kind = Number(body.targetKind);
    const id = String(body.targetId ?? '');
    if (kind === SavedTargetKind.Project) savedProjects.add(id);
    else if (kind === SavedTargetKind.Unit) savedUnits.add(id);
    return new Response(null, { status: 204 });
  }

  const unsaveMatch = /^\/marketplace\/saved\/(\d+)\/([^/]+)$/.exec(path);
  if (unsaveMatch && method === 'DELETE') {
    const kind = Number(unsaveMatch[1]);
    const id = unsaveMatch[2] ?? '';
    if (kind === SavedTargetKind.Project) savedProjects.delete(id);
    else if (kind === SavedTargetKind.Unit) savedUnits.delete(id);
    return new Response(null, { status: 204 });
  }

  if (/^\/marketplace\/sponsored\/[^/]+\/(impression|click)$/.test(path) && method === 'POST') {
    return new Response(null, { status: 204 });
  }

  return null;
}
