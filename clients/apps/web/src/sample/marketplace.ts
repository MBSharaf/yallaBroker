import { PostStatus, ProjectStatus, SavedTargetKind, UnitStatus, VisibilityMode, type CommunityDto, type Post, type Project, type Unit, type UnitOffer } from '@yallabroker/core';
import { PINTEREST_ARCHITECTURE, resolveProjectGallery, resolveProjectPhoto, resolveUnitPhoto } from '../spatial/demoMedia';
import { sampleDrawing, sampleMasterPlan } from './drawings';
import type { SampleState } from './data';
import { done, json, pageOf, problem } from './respond';
import { sharedLink } from './publicListing';
import { OWN_DEVELOPER } from './seed';

const community = (id: string, slug: string, nameEn: string, nameAr: string, descriptionEn: string, descriptionAr: string, coverImageUrl: string, displayOrder: number): CommunityDto => ({
  id, slug, nameEn, nameAr, descriptionEn, descriptionAr, coverImageUrl, postingRules: null, isActive: true, isArchived: false, displayOrder, postsCount: 0,
});

const initialCommunities = () => [
  community('comm-new-cairo', 'new-cairo', 'New Cairo', 'القاهرة الجديدة', 'Fifth Settlement and Mostakbal City', 'التجمع الخامس ومدينة المستقبل', PINTEREST_ARCHITECTURE.compoundWarmLouvers, 1),
  community('comm-north-coast', 'north-coast', 'North Coast', 'الساحل الشمالي', 'Ras El Hekma and the coast', 'رأس الحكمة ومشروعات الساحل', PINTEREST_ARCHITECTURE.coastalInfinitySea, 2),
  community('comm-zayed', 'sheikh-zayed', 'Sheikh Zayed', 'الشيخ زايد', 'Homes and offices in West Cairo', 'سكني وإداري في غرب القاهرة', PINTEREST_ARCHITECTURE.villaGoldenSunset, 3),
  community('comm-capital', 'new-capital', 'New Capital', 'العاصمة الإدارية', 'Launches in the New Capital', 'مشروعات العاصمة الإدارية', PINTEREST_ARCHITECTURE.hubCurvedAtrium, 4),
];

const communities = initialCommunities();
const postCommunities = new Map<string, string[]>([['post-1', ['comm-new-cairo']], ['post-2', ['comm-new-cairo']], ['post-3', ['comm-north-coast']], ['post-4', ['comm-zayed']]]);
const pinned = new Set<string>(['comm-new-cairo:post-1']);
const savedProjects = new Set<string>(['p-sidi-cove']);
const savedUnits = new Set<string>(['u-1']);

const SAMPLE_COMMISSION_RATE = 3;

interface Listed {
  developer: { id: string; name: string };
  project: Project;
}

/** Every item was changed at another moment, as in a real market. */
const changedAt = (id: string) => new Date(Date.now() - (([...id].reduce((sum, letter) => sum + letter.charCodeAt(0) * 7, 0) % 96) + 1) * 3_600_000).toISOString();

/** The market as an approved VIP brokerage sees it: published projects of every developer. */
function marketOf(state: SampleState) {
  const listed: Listed[] = [
    ...state.projects.map((project) => ({ developer: { ...OWN_DEVELOPER, name: state.profile.companyName }, project })),
    ...state.market.flatMap((developer) => developer.projects.map((project) => ({ developer: { id: developer.id, name: developer.name }, project }))),
  ].filter(({ project }) => project.status === ProjectStatus.Published);
  const units = [...state.units, ...state.market.flatMap((developer) => developer.units)].filter(
    (unit) => unit.status !== UnitStatus.Suspended && unit.visibilityMode !== VisibilityMode.SummaryOnly && listed.some(({ project }) => project.id === unit.projectId),
  );
  const offers = state.offers.filter((offer) => offer.isActive);
  const projectCard = ({ developer, project: p }: Listed) => ({
    id: p.id, developerId: developer.id, developerName: developer.name, name: p.name, type: p.type, city: p.city, district: p.district,
    coverImageUrl: resolveProjectPhoto(p.id, p.type), deliveryDate: p.deliveryDate, downPaymentPercent: p.downPaymentPercent, installmentYears: p.installmentYears,
    visibilityMode: p.visibilityMode, earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc,
    isPrivateVipAccess: p.visibilityMode === VisibilityMode.MyVipPartnersOnly, isEarlyAccessActive: p.visibilityMode === VisibilityMode.PlatformVipEarlyAccess, isSummaryOnly: p.visibilityMode === VisibilityMode.SummaryOnly,
    fromPrice: p.fromPrice, currencyCode: 'EGP', availableUnitsCount: p.visibilityMode === VisibilityMode.SummaryOnly ? null : p.availableCount,
    activeOfferCount: offers.filter((offer) => offer.projectId === p.id).length, updatedAtUtc: changedAt(p.id),
  });
  const unitCard = (u: Unit) => {
    const { developer, project: p } = listed.find((item) => item.project.id === u.projectId) as Listed;
    return {
      id: u.id, developerId: developer.id, developerName: developer.name, projectId: p.id, projectName: p.name, projectType: p.type, city: p.city, district: p.district,
      code: u.code, unitType: u.type, areaSqm: u.areaSqm, bedrooms: u.bedrooms, bathrooms: u.bathrooms, floor: u.floor, view: u.view, finishing: u.finishing,
      price: u.price, currencyCode: 'EGP', downPayment: u.downPayment, status: u.status, visibilityMode: u.visibilityMode, earlyAccessEndsAtUtc: u.earlyAccessEndsAtUtc,
      isPrivateVipAccess: u.visibilityMode === VisibilityMode.MyVipPartnersOnly, isEarlyAccessActive: u.visibilityMode === VisibilityMode.PlatformVipEarlyAccess,
      hasActiveOffer: offers.some((offer) => offer.unitId === u.id || (offer.unitId === null && offer.projectId === u.projectId)),
      updatedAtUtc: changedAt(u.id), coverImageUrl: u.coverImageUrl ?? resolveUnitPhoto(u.id, u.projectId),
      commission: { ratePercent: u.commissionPercent ?? SAMPLE_COMMISSION_RATE, amount: Math.round((u.price * (u.commissionPercent ?? SAMPLE_COMMISSION_RATE)) / 100), bonusAmount: 0 },
    };
  };
  const offerCard = (o: UnitOffer) => ({
    id: o.id, developerId: OWN_DEVELOPER.id, developerName: state.profile.companyName, projectId: o.projectId, projectName: o.projectName, unitId: o.unitId, unitCode: o.unitCode,
    title: o.title, description: o.description, discountPercent: o.discountPercent, discountAmount: o.discountAmount, offerPrice: o.offerPrice, startsAtUtc: o.startsAtUtc, endsAtUtc: o.endsAtUtc,
  });
  const postCard = (p: Post) => ({
    id: p.id, developerId: OWN_DEVELOPER.id, developerName: state.profile.companyName, projectId: p.projectId, projectName: p.projectName, unitId: p.unitId, title: p.title, body: p.body, postType: p.type,
    visibilityMode: p.visibilityMode, earlyAccessEndsAtUtc: p.earlyAccessEndsAtUtc, publishedAtUtc: p.publishedAtUtc ?? p.createdAtUtc,
    assets: p.projectId ? [{ id: `${p.id}-photo`, role: 7, fileName: `${p.title}.jpg`, contentType: 'image/jpeg', url: p.unitId ? resolveUnitPhoto(p.unitId, p.projectId) : resolveProjectPhoto(p.projectId) }] : [],
  });
  const feed = state.posts
    .filter((post) => post.status === PostStatus.Published)
    .map((post) => ({ post: postCard(post), communityIds: postCommunities.get(post.id) ?? [], isPinned: [...pinned].some((key) => key.endsWith(`:${post.id}`)) }));
  return { listed, units, offers, projectCard, unitCard, offerCard, feed };
}

type Market = ReturnType<typeof marketOf>;

const number = (url: URL, name: string) => (url.searchParams.get(name) ? Number(url.searchParams.get(name)) : null);
const words = (url: URL) => (url.searchParams.get('search') ?? '').trim().toLowerCase();
const has = (search: string, ...parts: (string | null)[]) => !search || parts.some((part) => part?.toLowerCase().includes(search));
const same = (url: URL, name: string, value: string | number | null) => !url.searchParams.get(name) || url.searchParams.get(name) === String(value);
const within = (value: number | null, min: number | null, max: number | null) => (min === null || (value ?? 0) >= min) && (max === null || (value !== null && value <= max));

function sorted<T>(items: T[], by: string | null, price: (item: T) => number | null, name: (item: T) => string, area?: (item: T) => number) {
  if (by === 'price_asc') return items.toSorted((a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity));
  if (by === 'price_desc') return items.toSorted((a, b) => (price(b) ?? 0) - (price(a) ?? 0));
  if (by === 'area_desc' && area) return items.toSorted((a, b) => area(b) - area(a));
  if (by === 'name') return items.toSorted((a, b) => name(a).localeCompare(name(b)));
  return items;
}

function findProjects(market: Market, url: URL) {
  const search = words(url);
  const cards = market.listed.map(market.projectCard).filter(
    (p) =>
      has(search, p.name, p.city, p.district, p.developerName) && same(url, 'developerId', p.developerId) && same(url, 'city', p.city) && same(url, 'district', p.district) && same(url, 'projectType', p.type) &&
      within(p.fromPrice, number(url, 'minPrice'), number(url, 'maxPrice')) && (url.searchParams.get('hasOffersOnly') !== 'true' || p.activeOfferCount > 0) && (url.searchParams.get('earlyAccessOnly') !== 'true' || p.isEarlyAccessActive),
  );
  return sorted(cards, url.searchParams.get('sortBy'), (p) => p.fromPrice, (p) => p.name);
}

function findUnits(market: Market, url: URL) {
  const search = words(url);
  const rooms = number(url, 'bedrooms');
  const cards = market.units.map(market.unitCard).filter(
    (u) =>
      has(search, u.code, u.projectName, u.city, u.district, u.developerName, u.view) && same(url, 'developerId', u.developerId) && same(url, 'projectId', u.projectId) && same(url, 'city', u.city) && same(url, 'district', u.district) &&
      same(url, 'projectType', u.projectType) && same(url, 'unitType', u.unitType) && same(url, 'status', u.status) && (rooms === null || u.bedrooms === rooms) &&
      within(u.price, number(url, 'minPrice'), number(url, 'maxPrice')) && within(u.areaSqm, number(url, 'minArea'), number(url, 'maxArea')) &&
      (url.searchParams.get('hasOffersOnly') !== 'true' || u.hasActiveOffer) && (url.searchParams.get('earlyAccessOnly') !== 'true' || u.isEarlyAccessActive),
  );
  // Without a chosen order the projects take turns, so one project does not fill the first page.
  const turn = new Map<string, number>();
  const turns = new Map(cards.map((u) => [u.id, turn.set(u.projectId, (turn.get(u.projectId) ?? 0) + 1).get(u.projectId) ?? 0]));
  if (!['price_asc', 'price_desc', 'area_desc'].includes(url.searchParams.get('sortBy') ?? '')) cards.sort((a, b) => (turns.get(a.id) ?? 0) - (turns.get(b.id) ?? 0));
  return sorted(cards, url.searchParams.get('sortBy'), (u) => u.price, (u) => u.code, (u) => u.areaSqm);
}

const developersOf = (state: SampleState) => [
  { ...OWN_DEVELOPER, name: state.profile.companyName, about: state.profile.about, website: state.profile.website, phone: state.profile.phone, email: state.profile.email, logoUrl: PINTEREST_ARCHITECTURE.villaGlassPavilion, coverUrl: PINTEREST_ARCHITECTURE.villaGoldenSunset },
  ...state.market.map(({ id, name, about, email }) => ({ id, name, about, website: null, phone: null, email, logoUrl: null, coverUrl: id === 'c-marina' ? PINTEREST_ARCHITECTURE.coastalTieredGolden : PINTEREST_ARCHITECTURE.compoundCurvedGarden })),
];

const countPosts = (market: Market) => communities.map((item) => ({ ...item, postsCount: market.feed.filter((entry) => entry.communityIds.includes(item.id)).length }));

export function handleSampleMarketplace(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  const market = marketOf(state);

  if (method === 'GET') {
    if (path === '/marketplace/overview') {
      const cards = market.listed.map(market.projectCard);
      return json({
        isPlatformVip: true, totalApprovedDevelopers: developersOf(state).length, visibleProjectsCount: cards.length, activeOffersCount: market.offers.length, savedItemsCount: savedProjects.size + savedUnits.size,
        featuredSlots: cards.slice(0, 1).map((project) => ({ campaignId: 'cmp-palm-launch', targetType: 1, badgeLabelEn: 'Featured', badgeLabelAr: 'مميز', endsAtUtc: new Date(Date.now() + 7 * 86_400_000).toISOString(), project })),
        communities: countPosts(market), latestOffers: market.offers.map(market.offerCard), latestProjects: cards,
      });
    }
    if (path === '/marketplace/projects') return json(pageOf(findProjects(market, url), url, 20));
    if (path === '/marketplace/units') return json(pageOf(findUnits(market, url), url));
    if (path === '/marketplace/offers') {
      return json(pageOf(market.offers.map(market.offerCard).filter((offer) => same(url, 'developerId', offer.developerId) && same(url, 'projectId', offer.projectId)), url, 20));
    }
    if (path === '/marketplace/communities') return json(countPosts(market).filter((item) => item.isActive && !item.isArchived));
    if (path === '/admin/communities' || path === '/developer/communities') return json(countPosts(market).filter((item) => path === '/admin/communities' || (item.isActive && !item.isArchived)));
    if (path === '/marketplace/feed') {
      const communityId = url.searchParams.get('communityId');
      return json(pageOf(market.feed.filter(({ post, communityIds }) => (!communityId || communityIds.includes(communityId)) && same(url, 'developerId', post.developerId) && same(url, 'postType', post.postType)), url, 20));
    }
    if (path === '/marketplace/saved') {
      return json({
        projects: market.listed.filter(({ project }) => savedProjects.has(project.id)).map(market.projectCard),
        units: market.units.filter((unit) => savedUnits.has(unit.id)).map(market.unitCard),
      });
    }
    if (path === '/marketplace/developers') {
      const search = words(url);
      return json(pageOf(developersOf(state).filter((item) => has(search, item.name, item.about)).map((item) => ({
        id: item.id, name: item.name, countryCode: 'EG', about: item.about, website: item.website, logoUrl: item.logoUrl,
        visibleProjectsCount: market.listed.filter(({ developer }) => developer.id === item.id).length, activeOffersCount: item.id === OWN_DEVELOPER.id ? market.offers.length : 0,
      })), url, 20));
    }
  }

  const [, , kind, id = '', sub] = path.split('/');
  if (method === 'GET' && kind === 'developers') {
    const found = developersOf(state).find((item) => item.id === id);
    if (!found) return problem(404, 'TARGET_NOT_FOUND');
    const own = found.id === OWN_DEVELOPER.id;
    return json({ ...found, countryCode: 'EG', projects: market.listed.filter(({ developer }) => developer.id === id).map(market.projectCard), recentPosts: own ? market.feed.map(({ post }) => post) : [], activeOffers: own ? market.offers.map(market.offerCard) : [] });
  }
  if (method === 'GET' && kind === 'projects') {
    const found = market.listed.find(({ project }) => project.id === id);
    if (!found) return problem(404, 'TARGET_NOT_FOUND');
    const p = found.project;
    const developer = developersOf(state).find((item) => item.id === found.developer.id);
    const hidden = p.visibilityMode === VisibilityMode.SummaryOnly;
    const all = [...state.units, ...state.market.flatMap((item) => item.units)].filter((unit) => unit.projectId === p.id && unit.status === UnitStatus.Available);
    return json({
      summary: market.projectCard(found), description: p.description, facilities: p.facilities,
      developerAbout: developer?.about ?? null, developerWebsite: developer?.website ?? null, developerPhone: developer?.phone ?? null, developerEmail: developer?.email ?? null,
      assets: resolveProjectGallery(p.id).map((photo, index) => ({ id: `${p.id}-${index}`, role: index === 0 ? 2 : 3, fileName: `${p.name}.jpg`, contentType: 'image/jpeg', url: photo })),
      offers: market.offers.filter((offer) => offer.projectId === p.id).map(market.offerCard),
      units: hidden ? [] : market.units.filter((unit) => unit.projectId === p.id).map(market.unitCard),
      summaryOnlyModels: hidden
        ? [...new Set(all.map((unit) => unit.type))].map((unitType) => {
            const same = all.filter((unit) => unit.type === unitType);
            const areas = same.map((unit) => unit.areaSqm);
            return { unitType, bedrooms: null, minAreaSqm: Math.min(...areas), maxAreaSqm: Math.max(...areas), fromPrice: Math.min(...same.map((unit) => unit.price)), currencyCode: 'EGP' };
          })
        : [],
    });
  }
  if (method === 'GET' && kind === 'units') {
    const unit = market.units.find((item) => item.id === id);
    const found = market.listed.find(({ project }) => project.id === unit?.projectId);
    if (!unit || !found) return problem(404, 'TARGET_NOT_FOUND');
    const p = found.project;
    const card = market.unitCard(unit);
    if (sub === 'share-card') {
      return json({
        developerName: card.developerName, projectName: p.name, city: p.city, district: p.district, unitType: unit.type, areaSqm: unit.areaSqm, bedrooms: unit.bedrooms, bathrooms: unit.bathrooms, floor: unit.floor, view: unit.view, finishing: unit.finishing,
        price: unit.price, currencyCode: 'EGP', downPayment: unit.downPayment, installmentYears: p.installmentYears, deliveryDate: p.deliveryDate, coverImageUrl: card.coverImageUrl,
        shareTextAr: `*${p.name}* — ${card.developerName}\nالمساحة: ${unit.areaSqm} م²\nالسعر: ${unit.price.toLocaleString('en-US')} جنيه\n\nالصور والتفاصيل:\n${sharedLink('u', unit.id)}`,
        shareTextEn: `*${p.name}* by ${card.developerName}\nArea: ${unit.areaSqm} sqm\nPrice: EGP ${unit.price.toLocaleString('en-US')}\n\nPhotos and details:\n${sharedLink('u', unit.id)}`,
      });
    }
    return json({
      summary: card, description: unit.description, projectDeliveryDate: p.deliveryDate, projectDownPaymentPercent: p.downPaymentPercent, projectInstallmentYears: unit.installmentYears ?? p.installmentYears,
      assets: [card.coverImageUrl, ...resolveProjectGallery(p.id)].map((photo, index) => ({ id: `${unit.id}-${index}`, role: 3, fileName: `${unit.code}.jpg`, contentType: 'image/jpeg', url: photo })),
      offers: market.offers.filter((offer) => offer.projectId === p.id && (offer.unitId === null || offer.unitId === unit.id)).map(market.offerCard),
      extras: unit.extras,
      drawing: sampleDrawing(unit),
      masterPlan: sampleMasterPlan(unit),
    });
  }
  if (method === 'GET' && kind === 'communities' && id) {
    const found = countPosts(market).find((item) => item.slug === decodeURIComponent(id));
    if (!found) return problem(404, 'TARGET_NOT_FOUND');
    const items = market.feed.filter((entry) => entry.communityIds.includes(found.id));
    return json({ community: found, pinnedPosts: items.filter((entry) => pinned.has(`${found.id}:${entry.post.id}`)), feed: pageOf(items, url, 20) });
  }
  if (kind === 'saved') {
    const targetKind = Number(method === 'POST' ? body.targetKind : id);
    const target = String(method === 'POST' ? body.targetId : sub);
    const list = targetKind === SavedTargetKind.Project ? savedProjects : savedUnits;
    if (method === 'POST') list.add(target);
    else list.delete(target);
    return done();
  }
  if (kind === 'sponsored') return done();

  // The platform team's communities.
  if (path === '/admin/communities' && method === 'POST') {
    const created = { ...community(`comm-${Date.now()}`, String(body.slug), String(body.nameEn), String(body.nameAr), (body.descriptionEn as string) ?? '', (body.descriptionAr as string) ?? '', '', communities.length + 1), coverImageUrl: null };
    communities.push(created);
    return json(created, 201);
  }
  const admin = /^\/admin\/communities\/([^/]+)(?:\/posts\/([^/]+)\/pin)?$/.exec(path);
  if (admin) {
    const found = communities.find((item) => item.id === admin[1]);
    if (!found) return problem(404, 'TARGET_NOT_FOUND');
    if (admin[2]) {
      if (body.isPinned) pinned.add(`${found.id}:${admin[2]}`);
      else pinned.delete(`${found.id}:${admin[2]}`);
      return done();
    }
    if (method === 'DELETE') Object.assign(found, { isArchived: true, isActive: false });
    else Object.assign(found, { ...body, id: found.id });
    return method === 'DELETE' ? done() : json(found);
  }
  const assigned = /^\/developer\/posts\/([^/]+)\/communities$/.exec(path);
  if (assigned?.[1] && method === 'PUT') {
    postCommunities.set(assigned[1], (body.communityIds as string[]) ?? []);
    return done();
  }
  return null;
}
