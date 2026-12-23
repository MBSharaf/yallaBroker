import {
  CompanyStatus,
  CompanyType,
  DataScope,
  ImportRowKind,
  ImportStatus,
  MembershipStatus,
  PostStatus,
  ProjectStatus,
  UnitStatus,
  VisibilityMode,
  type PriceSheetImport,
  type Project,
  type Unit,
} from '@yallabroker/core';
import {
  ADMIN_PERMISSIONS,
  createInitialSampleState,
  SAMPLE_PERMISSIONS,
  SAMPLE_USERS,
  type SamplePersona,
  type SampleState,
} from './data';
import { handleSampleBilling } from './billing';
import { handleSampleBrokerage } from './brokerage';
import { handleSampleChat, waitingChats } from './chat';
import { handleSampleAdminControl } from './adminControl';
import { handleSampleClientControl, startSampleClientControl } from './clientControl';
import { handleSampleCompanyControl, startSampleCompanyControl } from './companyControl';
import { getSampleCrmMetrics, handleSampleCrm, startSampleCrm } from './crm';
import { handleSampleCommissions, startSampleCommissions } from './commissions';
import { handleSampleKnowledgeAndReports } from './knowledgeAndReports';
import { handleSampleMarketplace } from './marketplace';
import { resolveProjectPhoto, resolveUnitPhoto } from '../spatial/demoMedia';
import { handleSampleNotifications } from './notifications';
import { brokerageMembers, handleSampleExtra } from './extra';
import { done, json, pageOf, pdfUrl, problem } from './respond';
import { handleSampleSupport } from './support';
import { handleSamplePlatformAdmin } from './platformAdmin';

/** Who is signed in. Only this browser keeps it, so a reload does not sign anybody out. */
const STORAGE_KEY = 'yb-sample-session';
/** The same for the three sample accounts. It opens nothing but this sample data. */
const SAMPLE_PASSWORD = 'YallaBroker@2026';

const state: SampleState = createInitialSampleState();
startSampleCrm(state.units);
startSampleClientControl(state);
startSampleCommissions();
startSampleCompanyControl(state);
/** Files that are made when somebody opens them. */
const PDF = '#pdf';
const imports = new Map<string, PriceSheetImport>();
const uploads = new Map<string, string>();

function signedInAs(): SamplePersona | null {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'developer' || saved === 'brokerage' || saved === 'admin' ? saved : null;
}

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

function recalcProject(projectId: string) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const projectUnits = state.units.filter((u) => u.projectId === projectId);
  const open = projectUnits.filter((u) => u.status === UnitStatus.Available);
  project.unitCount = projectUnits.length;
  project.availableCount = open.length;
  project.fromPrice = open.length > 0 ? Math.min(...open.map((u) => u.price)) : null;
}

async function parseBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function handleCsvImport(projectId: string, form: FormData): Promise<Response> {
  const file = form.get('file') as File | null;
  const fileName = file?.name ?? 'sheet.csv';
  const text = file ? await file.text() : '';
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return problem(400, 'SHEET_EMPTY');
  }
  const headerLine = lines[0] ?? '';
  const sep = headerLine.includes(';') ? ';' : ',';
  const headers = headerLine.split(sep).map((h) => h.replace(/^"|"$/g, '').trim());
  const mapping: Record<string, string> = {};
  for (const h of headers) {
    const low = h.toLowerCase();
    if (/code|كود|رقم/.test(low) && !mapping.code) mapping.code = h;
    else if (/price|سعر|اجمالي|إجمالي/.test(low) && !/meter|متر/.test(low) && !mapping.price) mapping.price = h;
    else if (/area|مساح/.test(low) && !mapping.areaSqm) mapping.areaSqm = h;
    else if (/status|حال/.test(low) && !mapping.status) mapping.status = h;
  }

  const existingByCode = new Map(state.units.filter((u) => u.projectId === projectId).map((u) => [u.code.toLowerCase(), u]));
  const rows = lines.slice(1).map((line, index) => {
    const cells = line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
    const get = (field: string) => {
      const idx = headers.indexOf(mapping[field] ?? '');
      return idx >= 0 ? cells[idx] ?? '' : '';
    };
    const code = get('code');
    if (code.startsWith('=') || code.startsWith('+') || code.startsWith('@')) {
      return { rowNumber: index + 2, kind: ImportRowKind.Error, code: null, changes: [], reopensUnit: false, errorCode: 'FORMULA_NOT_ALLOWED' };
    }
    if (!code) {
      return { rowNumber: index + 2, kind: ImportRowKind.Error, code: null, changes: [], reopensUnit: false, errorCode: 'CODE_MISSING' };
    }
    const priceNum = Number(get('price').replace(/[^\d.]/g, ''));
    const areaNum = Number(get('areaSqm').replace(/[^\d.]/g, '')) || 120;
    if (!priceNum || priceNum <= 0) {
      return { rowNumber: index + 2, kind: ImportRowKind.Error, code, changes: [], reopensUnit: false, errorCode: 'PRICE_INVALID' };
    }
    const existing = existingByCode.get(code.toLowerCase());
    if (!existing) {
      return {
        rowNumber: index + 2, kind: ImportRowKind.New, code, reopensUnit: false, errorCode: null,
        changes: [
          { field: 'price', old: null, new: String(priceNum) },
          { field: 'areaSqm', old: null, new: String(areaNum) },
        ],
      };
    }
    if (existing.price !== priceNum) {
      return {
        rowNumber: index + 2, kind: ImportRowKind.Changed, code, reopensUnit: false, errorCode: null,
        changes: [{ field: 'price', old: String(existing.price), new: String(priceNum) }],
      };
    }
    return { rowNumber: index + 2, kind: ImportRowKind.Unchanged, code, changes: [], reopensUnit: false, errorCode: null };
  });

  const batch: PriceSheetImport = {
    id: uid('imp'),
    projectId,
    fileName,
    status: ImportStatus.PreviewReady,
    headers,
    mapping,
    newCount: rows.filter((r) => r.kind === ImportRowKind.New).length,
    changedCount: rows.filter((r) => r.kind === ImportRowKind.Changed).length,
    unchangedCount: rows.filter((r) => r.kind === ImportRowKind.Unchanged).length,
    errorCount: rows.filter((r) => r.kind === ImportRowKind.Error).length,
    missingFromFileCount: 0,
    rows,
  };
  imports.set(batch.id, batch);
  return json(batch, 201);
}

/** The price list is open to visitors. */
const publicPrices = (method: string, path: string, url: URL) => handleSampleBilling(method, path, url, state, {}) ?? problem(404, 'NOT_FOUND');

async function routeApi(method: string, urlObj: URL, init?: RequestInit): Promise<Response> {
  const path = urlObj.pathname.replace(/^.*\/api\/v1/, '');
  const now = new Date().toISOString();

  // Uploads stay in this browser
  if (path.startsWith('/upload/')) {
    const key = decodeURIComponent(path.slice('/upload/'.length));
    if (init?.body instanceof Blob) {
      uploads.set(key, URL.createObjectURL(init.body));
    }
    return new Response(null, { status: 200 });
  }

  // Public project teaser
  const pubMatch = /^\/public\/projects\/([^/]+)$/.exec(path);
  if (pubMatch && method === 'GET') {
    const p = state.projects.find((item) => item.id === pubMatch[1]);
    if (!p || p.status !== ProjectStatus.Published || (p.visibilityMode !== VisibilityMode.Public && p.visibilityMode !== VisibilityMode.SummaryOnly)) {
      return problem(404, 'PROJECT_NOT_FOUND');
    }
    return json({ name: p.name, developerName: state.profile.companyName, type: p.type, city: p.city, district: p.district, fromPrice: p.fromPrice });
  }

  // Auth
  if (path === '/auth/login' && method === 'POST') {
    const body = await parseBody(init);
    const email = String(body.email ?? '').trim().toLowerCase();
    const found = (Object.keys(SAMPLE_USERS) as SamplePersona[]).find((key) => SAMPLE_USERS[key].email === email);
    if (!found || body.password !== SAMPLE_PASSWORD) return problem(401, 'INVALID_CREDENTIALS');
    localStorage.setItem(STORAGE_KEY, found);
    return json({ requiresMfa: false, mfaChallengeToken: null, accessToken: null, refreshToken: null, user: SAMPLE_USERS[found] });
  }
  if (path === '/onboarding/document-requirements' && method === 'GET') {
    const ct = Number(urlObj.searchParams.get('companyType') ?? 1);
    return json(state.requirements.filter((r) => r.companyType === ct));
  }
  const publicBody = await parseBody(init);
  const extra = handleSampleExtra(method, path, urlObj, state, publicBody);
  const persona = signedInAs();
  // Mail, applications and two-step sign-in answer before sign-in too: they are not open here.
  if (extra?.status === 503) return extra;
  if (!persona) return path === '/billing/pricing' ? publicPrices(method, path, urlObj) : problem(401, 'UNAUTHENTICATED');
  state.persona = persona;
  if (path === '/auth/me' && method === 'GET') return json(SAMPLE_USERS[persona]);
  if (path === '/auth/logout' && method === 'POST') {
    localStorage.removeItem(STORAGE_KEY);
    return done();
  }
  if (extra) return extra;
  if (path.startsWith('/support/') || path.startsWith('/admin/support/')) {
    const handled = handleSampleSupport(method, path, urlObj, state, publicBody);
    if (handled) return handled;
  }
  if (path === '/auth/sessions' && method === 'GET') {
    return json([{ deviceId: 'dev-browser', clientPlatform: 'web', deviceName: 'Chrome', lastIpAddress: '41.33.0.10', lastSeenAtUtc: now, isCurrentSession: true }]);
  }
  if (path === '/auth/login-activity' && method === 'GET') {
    return json([{ id: 1, clientPlatform: 'web', ipAddress: '41.33.0.10', outcome: 1, occurredAtUtc: now }]);
  }

  if (/^\/(commissions|crm|developer|team)\//.test(path)) {
    const handled = handleSampleCompanyControl(method, path, urlObj, state, publicBody);
    if (handled) return handled;
  }

  // Team & Permissions
  if (path === '/team/my-permissions' && method === 'GET') {
    const user = SAMPLE_USERS[state.persona];
    const perms = state.persona === 'admin'
      ? ADMIN_PERMISSIONS
      : state.persona === 'brokerage'
        ? SAMPLE_PERMISSIONS.filter((p) => ['company', 'billing', 'team', 'audit', 'roles', 'reports', 'marketplace', 'broker_chat', 'pipeline'].includes(p.module)).map((p) => p.key)
        : SAMPLE_PERMISSIONS.filter((p) => !['marketplace', 'broker_chat', 'pipeline'].includes(p.module)).map((p) => p.key);
    return json({ dataScope: DataScope.Company, isCompanyOwner: user.isCompanyOwner, effectivePermissions: perms });
  }
  if (path === '/team/permissions/catalog' && method === 'GET') return json(SAMPLE_PERMISSIONS);
  const members = state.persona === 'brokerage' ? brokerageMembers(state) : state.members;
  if (path === '/team/members' && method === 'GET') return json(members);
  const memberMatch = /^\/team\/members\/([^/]+)$/.exec(path);
  if (memberMatch && method === 'GET') {
    const found = members.find((m) => m.membershipId === memberMatch[1]);
    return found ? json(found) : problem(404, 'MEMBER_NOT_FOUND');
  }
  if (memberMatch && method === 'PATCH') {
    const body = await parseBody(init);
    const found = members.find((m) => m.membershipId === memberMatch[1]);
    if (!found) return problem(404, 'MEMBER_NOT_FOUND');
    found.fullName = String(body.fullName ?? found.fullName);
    found.jobTitle = String(body.jobTitle ?? found.jobTitle);
    return json(found);
  }
  if (/^\/team\/members\/([^/]+)\/activity$/.test(path) && method === 'GET') {
    return json([{ id: 1, summary: 'غيّر سعر الوحدة PC-A101', occurredAtUtc: now }]);
  }
  if (/^\/team\/members\/([^/]+)\/deactivate$/.test(path) && method === 'POST') {
    const id = path.split('/')[3];
    const m = state.members.find((item) => item.membershipId === id);
    if (m) m.status = MembershipStatus.Deactivated;
    return done();
  }
  if (/^\/team\/members\/([^/]+)\/reactivate$/.test(path) && method === 'POST') {
    const id = path.split('/')[3];
    const m = state.members.find((item) => item.membershipId === id);
    if (m) m.status = MembershipStatus.Active;
    return done();
  }
  if (path === '/team/invitations' && method === 'GET') return json(state.invitations);
  if (path === '/team/invitations' && method === 'POST') {
    const body = await parseBody(init);
    const role = state.roles.find((r) => r.id === body.roleId)?.name ?? '';
    const inv = {
      id: uid('inv'), email: String(body.email), fullName: String(body.fullName),
      jobTitle: String(body.jobTitle ?? ''), roleName: role, status: 1, expiresAtUtc: now,
    };
    state.invitations.unshift(inv);
    return json(inv, 201);
  }
  if (path.startsWith('/team/invitations/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.invitations = state.invitations.filter((i) => i.id !== id);
    return done();
  }
  if (path === '/team/roles' && method === 'GET') return json(state.roles);
  if (path === '/team/roles' && method === 'POST') {
    const body = await parseBody(init);
    const role = {
      id: uid('r'), name: String(body.name), description: String(body.description ?? ''),
      isOwnerRole: false, isSystemDefault: false, activeMembersCount: 0,
      permissions: (body.permissions as string[]) ?? [],
    };
    state.roles.push(role);
    return json(role, 201);
  }
  if (path === '/team/groups' && method === 'GET') return json(state.groups);
  if (path === '/team/groups' && method === 'POST') {
    const body = await parseBody(init);
    const group = { id: uid('g'), name: String(body.name), description: (body.description as string) ?? null, leaderMembershipId: null, membersCount: 0 };
    state.groups.push(group);
    return json(group, 201);
  }

  // Platform Admin
  if (path.startsWith('/admin/')) {
    const handled = handleSampleAdminControl(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }
  if (path === '/admin/companies' && method === 'GET') {
    const statusParam = urlObj.searchParams.get('status');
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const filtered = state.companies.filter(
      (c) => (!statusParam || c.status === Number(statusParam)) && (!search || c.name.toLowerCase().includes(search)),
    );
    const type = urlObj.searchParams.get('companyType');
    return json(pageOf(filtered.filter((c) => !type || c.companyType === Number(type)), urlObj, 25));
  }
  const adminCompMatch = /^\/admin\/companies\/([^/]+)$/.exec(path);
  if (adminCompMatch && method === 'GET') {
    const c = state.companies.find((item) => item.id === adminCompMatch[1]);
    return c ? json({ ...c, documents: c.documents.map((item) => ({ ...item, signedDownloadUrl: pdfUrl(`${c.name} - ${item.documentCode}`) })) }) : problem(404, 'COMPANY_NOT_FOUND');
  }
  const adminAction = /^\/admin\/companies\/([^/]+)\/(approve|reject|suspend|reactivate|under-review|platform-vip)$/.exec(path);
  if (adminAction) {
    const c = state.companies.find((item) => item.id === adminAction[1]);
    if (!c) return problem(404, 'COMPANY_NOT_FOUND');
    const body = await parseBody(init);
    if (adminAction[2] === 'approve') c.status = CompanyStatus.Approved;
    if (adminAction[2] === 'under-review') c.status = CompanyStatus.UnderReview;
    if (adminAction[2] === 'reject') { c.status = CompanyStatus.Rejected; c.rejectionReason = String(body.reason ?? ''); }
    if (adminAction[2] === 'suspend') { c.status = CompanyStatus.Suspended; c.suspensionReason = String(body.reason ?? ''); }
    if (adminAction[2] === 'reactivate') { c.status = CompanyStatus.Approved; c.suspensionReason = null; }
    if (adminAction[2] === 'platform-vip') c.isPlatformVip = Boolean(body.isPlatformVip);
    return done();
  }
  if (path === '/admin/verification-requirements' && method === 'GET') return json(state.requirements);
  if (path === '/admin/verification-requirements' && method === 'PUT') {
    const body = await parseBody(init);
    const idx = state.requirements.findIndex((r) => r.id === body.id);
    const existing = idx >= 0 ? state.requirements[idx] : undefined;
    if (existing) {
      const updated = { ...existing, ...body, id: existing.id };
      state.requirements[idx] = updated;
      return json(updated);
    }
    return json(body);
  }

  // Developer Catalog
  if (path === '/developer/overview' && method === 'GET') {
    const count = (s: number) => state.units.filter((u) => u.status === s).length;
    const availValue = state.units.filter((u) => u.status === UnitStatus.Available).reduce((sum, u) => sum + u.price, 0);
    const earlyCount = state.units.filter((u) => u.visibilityMode === VisibilityMode.PlatformVipEarlyAccess).length
      + state.projects.filter((p) => p.visibilityMode === VisibilityMode.PlatformVipEarlyAccess).length;
    const recentChanges = Object.entries(state.histories).flatMap(([unitId, h]) => {
      const unit = state.units.find((u) => u.id === unitId);
      if (!unit) return [];
      return [
        ...h.prices.map((p) => ({ unitCode: unit.code, projectName: unit.projectName, changedAtUtc: p.changedAtUtc, oldPrice: p.oldPrice, newPrice: p.newPrice, oldStatus: null, newStatus: null })),
        ...h.statuses.map((s) => ({ unitCode: unit.code, projectName: unit.projectName, changedAtUtc: s.changedAtUtc, oldPrice: null, newPrice: null, oldStatus: s.oldStatus, newStatus: s.newStatus })),
      ];
    }).sort((a, b) => b.changedAtUtc.localeCompare(a.changedAtUtc)).slice(0, 8);
    return json({
      projects: state.projects.length,
      publishedProjects: state.projects.filter((p) => p.status === ProjectStatus.Published).length,
      units: { available: count(UnitStatus.Available), reserved: count(UnitStatus.Reserved), sold: count(UnitStatus.Sold), suspended: count(UnitStatus.Suspended) },
      availableValue: availValue,
      earlyAccessItems: earlyCount,
      vipPartners: state.partners.length,
      recentChanges,
      ...getSampleCrmMetrics(),
      waitingForHumanConversations: waitingChats(),
    });
  }
  if (path === '/developer/profile' && method === 'GET') return json(state.profile);
  if (path === '/developer/profile' && method === 'PUT') {
    const body = await parseBody(init);
    state.profile = { ...state.profile, about: (body.about as string) ?? null, website: (body.website as string) ?? null, phone: (body.phone as string) ?? null, email: (body.email as string) ?? null };
    return json(state.profile);
  }
  if (path === '/developer/projects' && method === 'GET') return json(state.projects.map(withSampleCover));
  if (path === '/developer/projects' && method === 'POST') {
    const body = await parseBody(init);
    const p = {
      id: uid('p'), name: String(body.name), type: Number(body.type) || 1, city: String(body.city), district: String(body.district),
      description: (body.description as string) ?? null, facilities: (body.facilities as string) ?? null,
      deliveryDate: (body.deliveryDate as string) ?? null, downPaymentPercent: (body.downPaymentPercent as number) ?? null,
      installmentYears: (body.installmentYears as number) ?? null, status: ProjectStatus.Draft,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 0, availableCount: 0, fromPrice: null, rowVersion: uid('rv'), coverImageUrl: null,
    };
    state.projects.unshift(p);
    return json(p, 201);
  }
  const projMatch = /^\/developer\/projects\/([^/]+)$/.exec(path);
  if (projMatch) {
    const p = state.projects.find((item) => item.id === projMatch[1]);
    if (!p) return problem(404, 'PROJECT_NOT_FOUND');
    if (method === 'GET') return json(withSampleCover(p));
    if (method === 'PUT') {
      const body = await parseBody(init);
      Object.assign(p, {
        name: String(body.name ?? p.name), type: Number(body.type ?? p.type), city: String(body.city ?? p.city),
        district: String(body.district ?? p.district), description: (body.description as string) ?? null,
        facilities: (body.facilities as string) ?? null, deliveryDate: (body.deliveryDate as string) ?? null,
        downPaymentPercent: (body.downPaymentPercent as number) ?? null, installmentYears: (body.installmentYears as number) ?? null,
        rowVersion: uid('rv'),
      });
      return json(p);
    }
    if (method === 'DELETE') {
      state.units = state.units.filter((u) => u.projectId !== p.id);
      state.projects = state.projects.filter((item) => item.id !== p.id);
      return done();
    }
  }
  const projStatus = /^\/developer\/projects\/([^/]+)\/status$/.exec(path);
  if (projStatus && method === 'POST') {
    const p = state.projects.find((item) => item.id === projStatus[1]);
    if (!p) return problem(404, 'PROJECT_NOT_FOUND');
    const body = await parseBody(init);
    p.status = Number(body.status);
    return json(p);
  }
  const projVis = /^\/developer\/projects\/([^/]+)\/visibility$/.exec(path);
  if (projVis && method === 'PATCH') {
    const p = state.projects.find((item) => item.id === projVis[1]);
    if (!p) return problem(404, 'PROJECT_NOT_FOUND');
    const body = await parseBody(init);
    p.visibilityMode = Number(body.mode);
    p.earlyAccessEndsAtUtc = p.visibilityMode === VisibilityMode.PlatformVipEarlyAccess
      ? new Date(Date.now() + Number(body.durationHours ?? 24) * 3_600_000).toISOString()
      : null;
    return json(p);
  }
  const projImport = /^\/developer\/projects\/([^/]+)\/price-sheet-imports$/.exec(path);
  if (projImport?.[1] && method === 'POST' && init?.body instanceof FormData) {
    return handleCsvImport(projImport[1], init.body);
  }
  const impConfirm = /^\/developer\/price-sheet-imports\/([^/]+)\/confirm$/.exec(path);
  if (impConfirm?.[1] && method === 'POST') {
    const batch = imports.get(impConfirm[1]);
    if (!batch) return problem(404, 'IMPORT_NOT_FOUND');
    const proj = state.projects.find((p) => p.id === batch.projectId);
    for (const row of batch.rows) {
      if (row.kind === ImportRowKind.New && row.code) {
        const price = Number(row.changes.find((c) => c.field === 'price')?.new ?? 5_000_000);
        const area = Number(row.changes.find((c) => c.field === 'areaSqm')?.new ?? 120);
        state.units.push({
          id: uid('u'), projectId: batch.projectId, projectName: proj?.name ?? '', code: row.code, type: 1, areaSqm: area,
          bedrooms: 3, bathrooms: 2, floor: null, view: null, finishing: null, price, downPayment: null, description: null,
          status: UnitStatus.Available, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, rowVersion: uid('uv'), coverImageUrl: null,
        });
      } else if (row.kind === ImportRowKind.Changed && row.code) {
        const targetCode = row.code.toLowerCase();
        const u = state.units.find((x) => x.projectId === batch.projectId && x.code.toLowerCase() === targetCode);
        const newPrice = Number(row.changes.find((c) => c.field === 'price')?.new ?? 0);
        if (u && newPrice > 0) {
          const hist = (state.histories[u.id] ??= { prices: [], statuses: [] });
          hist.prices.unshift({ oldPrice: u.price, newPrice, source: 2, changedAtUtc: now });
          u.price = newPrice;
          u.rowVersion = uid('uv');
        }
      }
    }
    recalcProject(batch.projectId);
    batch.status = ImportStatus.Committed;
    return json(batch);
  }
  const impCancel = /^\/developer\/price-sheet-imports\/([^/]+)$/.exec(path);
  if (impCancel?.[1] && method === 'DELETE') {
    imports.delete(impCancel[1]);
    return done();
  }

  // Units
  if (path === '/developer/units' && method === 'GET') {
    const projectId = urlObj.searchParams.get('projectId');
    const statusParam = urlObj.searchParams.get('status');
    const search = (urlObj.searchParams.get('search') ?? '').toLowerCase();
    const filtered = state.units.filter(
      (u) => (!projectId || u.projectId === projectId)
        && (!statusParam || u.status === Number(statusParam))
        && (!search || u.code.toLowerCase().includes(search)),
    );
    return json(pageOf(filtered.map((u) => ({ ...u, coverImageUrl: resolveUnitPhoto(u.id, u.projectId) })), urlObj, 25));
  }
  if (path === '/developer/units' && method === 'POST') {
    const body = await parseBody(init);
    const proj = state.projects.find((p) => p.id === body.projectId);
    const unit: Unit = {
      id: uid('u'), projectId: String(body.projectId), projectName: proj?.name ?? '', code: String(body.code),
      type: Number(body.type) || 1, areaSqm: Number(body.areaSqm), bedrooms: (body.bedrooms as number) ?? null,
      bathrooms: (body.bathrooms as number) ?? null, floor: (body.floor as string) ?? null, view: (body.view as string) ?? null,
      finishing: (body.finishing as string) ?? null, price: Number(body.price), downPayment: (body.downPayment as number) ?? null,
      description: (body.description as string) ?? null, status: UnitStatus.Available, visibilityMode: VisibilityMode.Public,
      earlyAccessEndsAtUtc: null, rowVersion: uid('uv'), coverImageUrl: null,
    };
    state.units.unshift(unit);
    recalcProject(unit.projectId);
    return json(unit, 201);
  }
  if (path === '/developer/units/bulk-update' && method === 'POST') {
    const body = await parseBody(init);
    const ids = (body.unitIds as string[]) ?? [];
    const matched = state.units.filter((u) => ids.includes(u.id));
    for (const u of matched) {
      const hist = (state.histories[u.id] ??= { prices: [], statuses: [] });
      if (typeof body.pricePercentDelta === 'number') {
        const next = Math.round(u.price * (1 + body.pricePercentDelta / 100));
        hist.prices.unshift({ oldPrice: u.price, newPrice: next, source: 1, changedAtUtc: now });
        u.price = next;
      } else if (typeof body.priceFixedDelta === 'number') {
        const next = Math.max(1, u.price + body.priceFixedDelta);
        hist.prices.unshift({ oldPrice: u.price, newPrice: next, source: 1, changedAtUtc: now });
        u.price = next;
      }
      if (typeof body.status === 'number') {
        hist.statuses.unshift({ oldStatus: u.status, newStatus: body.status, source: 1, changedAtUtc: now });
        u.status = body.status;
      }
      if (typeof body.visibilityMode === 'number') {
        u.visibilityMode = body.visibilityMode;
        u.earlyAccessEndsAtUtc = u.visibilityMode === VisibilityMode.PlatformVipEarlyAccess
          ? new Date(Date.now() + Number(body.durationHours ?? 24) * 3_600_000).toISOString()
          : null;
      }
      u.rowVersion = uid('uv');
      recalcProject(u.projectId);
    }
    return json({ updatedCount: matched.length, unitIds: matched.map((u) => u.id) });
  }
  const unitSub = /^\/developer\/units\/([^/]+)(?:\/(price|status|visibility|history))?$/.exec(path);
  if (unitSub) {
    const u = state.units.find((item) => item.id === unitSub[1]);
    if (!u) return problem(404, 'UNIT_NOT_FOUND');
    const sub = unitSub[2];
    if (!sub && method === 'GET') return json({ ...u, coverImageUrl: resolveUnitPhoto(u.id, u.projectId) });
    if (!sub && method === 'PUT') {
      const body = await parseBody(init);
      Object.assign(u, {
        code: String(body.code ?? u.code), type: Number(body.type ?? u.type), areaSqm: Number(body.areaSqm ?? u.areaSqm),
        bedrooms: (body.bedrooms as number) ?? null, bathrooms: (body.bathrooms as number) ?? null,
        floor: (body.floor as string) ?? null, view: (body.view as string) ?? null, finishing: (body.finishing as string) ?? null,
        downPayment: (body.downPayment as number) ?? null, description: (body.description as string) ?? null, rowVersion: uid('uv'),
      });
      return json(u);
    }
    if (!sub && method === 'DELETE') {
      state.units = state.units.filter((x) => x.id !== u.id);
      recalcProject(u.projectId);
      return done();
    }
    if (sub === 'history' && method === 'GET') return json(state.histories[u.id] ?? { prices: [], statuses: [] });
    if (sub === 'price' && method === 'PATCH') {
      const body = await parseBody(init);
      const next = Number(body.price);
      const hist = (state.histories[u.id] ??= { prices: [], statuses: [] });
      hist.prices.unshift({ oldPrice: u.price, newPrice: next, source: 1, changedAtUtc: now });
      u.price = next;
      u.rowVersion = uid('uv');
      recalcProject(u.projectId);
      return json(u);
    }
    if (sub === 'status' && method === 'PATCH') {
      const body = await parseBody(init);
      const next = Number(body.status);
      const hist = (state.histories[u.id] ??= { prices: [], statuses: [] });
      hist.statuses.unshift({ oldStatus: u.status, newStatus: next, source: 1, changedAtUtc: now });
      u.status = next;
      u.rowVersion = uid('uv');
      recalcProject(u.projectId);
      return json(u);
    }
    if (sub === 'visibility' && method === 'PATCH') {
      const body = await parseBody(init);
      u.visibilityMode = Number(body.mode);
      u.earlyAccessEndsAtUtc = u.visibilityMode === VisibilityMode.PlatformVipEarlyAccess
        ? new Date(Date.now() + Number(body.durationHours ?? 24) * 3_600_000).toISOString()
        : null;
      u.rowVersion = uid('uv');
      return json(u);
    }
  }

  // VIP Partners & Grants
  if (path === '/developer/vip-partners' && method === 'GET') return json(state.partners);
  if (path === '/developer/vip-partners/search' && method === 'GET') {
    const q = (urlObj.searchParams.get('name') ?? '').toLowerCase();
    return json(
      state.companies
        .filter((c) => c.companyType === CompanyType.Brokerage && c.status === CompanyStatus.Approved && c.name.toLowerCase().includes(q))
        .map((c) => ({ id: c.id, name: c.name, isPlatformVip: c.isPlatformVip })),
    );
  }
  if (path === '/developer/vip-partners' && method === 'POST') {
    const body = await parseBody(init);
    const c = state.companies.find((item) => item.id === body.brokerageId);
    if (c && !state.partners.some((p) => p.brokerageId === c.id)) {
      state.partners.push({ brokerageId: c.id, name: c.name, isPlatformVip: c.isPlatformVip, addedAtUtc: now });
    }
    return done();
  }
  if (path.startsWith('/developer/vip-partners/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.partners = state.partners.filter((p) => p.brokerageId !== id);
    return done();
  }
  if (path === '/developer/visibility-grants' && method === 'GET') {
    const k = Number(urlObj.searchParams.get('targetKind'));
    const tid = urlObj.searchParams.get('targetId');
    return json(state.grants.filter((g) => g.targetKind === k && g.targetId === tid));
  }
  if (path === '/developer/visibility-grants' && method === 'POST') {
    const body = await parseBody(init);
    const c = state.companies.find((item) => item.id === body.brokerageId);
    if (!c) return problem(404, 'BROKERAGE_NOT_FOUND');
    const grant = { id: uid('gr'), targetKind: Number(body.targetKind), targetId: String(body.targetId), brokerageId: c.id, brokerageName: c.name, isPlatformVip: c.isPlatformVip, grantedAtUtc: now };
    state.grants.push(grant);
    return json(grant, 201);
  }
  if (path.startsWith('/developer/visibility-grants/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.grants = state.grants.filter((g) => g.id !== id);
    return done();
  }

  // WhatsApp
  if (path === '/developer/whatsapp-broadcast/generate' && method === 'POST') {
    const body = await parseBody(init);
    const p = state.projects.find((item) => item.id === body.projectId);
    if (!p) return problem(404, 'PROJECT_NOT_FOUND');
    const ar = body.language === 'ar';
    const link = `${window.location.origin}${window.location.pathname}#/p/${p.id}`;
    const priceLine = p.fromPrice
      ? (ar ? `الأسعار تبدأ من ${p.fromPrice.toLocaleString('en-US')} جنيه` : `Prices from EGP ${p.fromPrice.toLocaleString('en-US')}`)
      : '';
    const text = ar
      ? `*${p.name}* من ${state.profile.companyName}\n${p.district}، ${p.city}\n${priceLine}\n\nللاستفسار عن التوفر والأسعار:\n${link}`
      : `*${p.name}* by ${state.profile.companyName}\n${p.district}, ${p.city}\n${priceLine}\n\nFor availability and prices:\n${link}`;
    return json({ text, link });
  }

  // Posts
  if (path === '/developer/posts' && method === 'GET') return json(state.posts);
  if (path === '/developer/posts' && method === 'POST') {
    const body = await parseBody(init);
    const proj = state.projects.find((p) => p.id === body.projectId);
    const post = {
      id: uid('post'), title: String(body.title), body: String(body.body), type: Number(body.type) || 8,
      status: PostStatus.Draft, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null,
      projectId: proj?.id ?? null, projectName: proj?.name ?? null, unitId: null, unitCode: null,
      scheduledForUtc: null, publishedAtUtc: null, createdAtUtc: now, rowVersion: uid('pv'),
    };
    state.posts.unshift(post);
    return json(post, 201);
  }
  const postStatus = /^\/developer\/posts\/([^/]+)\/status$/.exec(path);
  if (postStatus && method === 'POST') {
    const p = state.posts.find((x) => x.id === postStatus[1]);
    if (!p) return problem(404, 'POST_NOT_FOUND');
    const body = await parseBody(init);
    p.status = Number(body.status);
    if (p.status === PostStatus.Published) p.publishedAtUtc = now;
    return json(p);
  }
  if (path.startsWith('/developer/posts/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.posts = state.posts.filter((p) => p.id !== id);
    return done();
  }

  // Offers
  if (path === '/developer/offers' && method === 'GET') return json(state.offers);
  if (path === '/developer/offers' && method === 'POST') {
    const body = await parseBody(init);
    const proj = state.projects.find((p) => p.id === body.projectId);
    const unit = state.units.find((u) => u.id === body.unitId);
    const offer = {
      id: uid('off'), projectId: String(body.projectId), projectName: proj?.name ?? '', unitId: unit?.id ?? null, unitCode: unit?.code ?? null,
      title: String(body.title), description: (body.description as string) ?? null,
      discountPercent: (body.discountPercent as number) ?? null, discountAmount: (body.discountAmount as number) ?? null,
      offerPrice: (body.offerPrice as number) ?? null, startsAtUtc: String(body.startsAtUtc ?? now),
      endsAtUtc: (body.endsAtUtc as string) ?? null, isActive: true, createdAtUtc: now,
    };
    state.offers.unshift(offer);
    return json(offer, 201);
  }
  const offerStop = /^\/developer\/offers\/([^/]+)\/stop$/.exec(path);
  if (offerStop && method === 'POST') {
    const o = state.offers.find((x) => x.id === offerStop[1]);
    if (!o) return problem(404, 'OFFER_NOT_FOUND');
    o.isActive = false;
    return json(o);
  }
  if (path.startsWith('/developer/offers/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.offers = state.offers.filter((o) => o.id !== id);
    return done();
  }

  // Assets
  if (path === '/developer/assets' && method === 'GET') {
    const kind = Number(urlObj.searchParams.get('ownerKind'));
    const ownerId = urlObj.searchParams.get('ownerId');
    return json(state.assets.filter((a) => a.ownerKind === kind && a.ownerId === ownerId).map((a) => (a.signedUrl === PDF ? { ...a, signedUrl: pdfUrl('Palm Crest East') } : a)));
  }
  if (path === '/developer/assets/presign' && method === 'POST') {
    const body = await parseBody(init);
    const key = `${uid('f')}-${String(body.fileName ?? 'file')}`;
    return json({ storageKey: key, uploadUrl: `/api/v1/upload/${encodeURIComponent(key)}`, method: 'PUT', expiresAtUtc: now, requiredHeaders: {} });
  }
  if (path === '/developer/assets' && method === 'POST') {
    const body = await parseBody(init);
    const key = String(body.storageKey);
    const asset = {
      id: uid('ast'), ownerKind: Number(body.ownerKind), ownerId: String(body.ownerId), role: Number(body.role),
      fileName: String(body.fileName), contentType: String(body.contentType), sizeBytes: Number(body.sizeBytes),
      sortOrder: 0, signedUrl: uploads.get(key) ?? pdfUrl('Palm Crest'), createdAtUtc: now,
    };
    state.assets.unshift(asset);
    return json(asset, 201);
  }
  if (path.startsWith('/developer/assets/') && method === 'DELETE') {
    const id = path.split('/')[3];
    state.assets = state.assets.filter((a) => a.id !== id);
    return done();
  }

  if (path.startsWith('/billing')) {
    const handled = handleSampleBilling(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (path.startsWith('/chat')) {
    const handled = handleSampleChat(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (path.startsWith('/crm')) {
    const body = await parseBody(init);
    const handled = handleSampleClientControl(method, path, urlObj, state, body) ?? handleSampleCrm(method, path, urlObj, state, body);
    if (handled) return handled;
  }

  if (path.startsWith('/commissions')) {
    const handled = handleSampleCommissions(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (path.startsWith('/knowledge') || path.startsWith('/reports')) {
    const handled = handleSampleKnowledgeAndReports(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (path.startsWith('/brokerage')) {
    const handled = handleSampleBrokerage(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (
    path.startsWith('/notifications')
    || path.startsWith('/marketplace/follows')
    || path.startsWith('/admin/sponsored-campaigns/push-quota')
    || path.startsWith('/admin/sponsored-campaigns/anti-spam-limit')
    || /\/admin\/sponsored-campaigns\/[^/]+\/push-boost$/.test(path)
  ) {
    const handled = handleSampleNotifications(method, path, urlObj, await parseBody(init));
    if (handled) return handled;
  }

  if (
    path.startsWith('/admin/analytics')
    || path.startsWith('/admin/sponsored-campaigns')
    || path.startsWith('/admin/moderation')
    || path.startsWith('/admin/announcements')
    || path === '/announcements/active'
    || path.startsWith('/admin/staff')
    || path.startsWith('/admin/roles')
    || path.startsWith('/admin/system')
  ) {
    const handled = handleSamplePlatformAdmin(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  if (path.startsWith('/marketplace') || path.startsWith('/admin/communities') || path === '/developer/communities' || /^\/developer\/posts\/[^/]+\/communities$/.test(path)) {
    const handled = handleSampleMarketplace(method, path, urlObj, state, await parseBody(init));
    if (handled) return handled;
  }

  return problem(404, 'NOT_FOUND');
}

const withSampleCover = (project: Project): Project => ({ ...project, coverImageUrl: resolveProjectPhoto(project.id, project.type) });

/** Answers every request of the site inside the browser. Only a build with VITE_SAMPLE_DATA=true contains this. */
export function installSampleServer() {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const urlObj = new URL(rawUrl, window.location.origin);
    if (urlObj.pathname.includes('/api/v1/')) {
      return routeApi((init?.method ?? 'GET').toUpperCase(), urlObj, init);
    }
    return originalFetch(input, init);
  };
}
