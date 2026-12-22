import {
  KnowledgeCategory,
  KnowledgeDocumentStatus,
  KnowledgeVisibilityMode,
  type KnowledgeDocumentDetail,
} from '@yallabroker/core';
import type { SampleState } from './data';
import { done, json, pdfUrl, problem } from './respond';
import { brokerageReport, developerReport, reportCsv } from './reports';
import { ago } from './seed';


function createInitialDocs(): KnowledgeDocumentDetail[] {
  return [
    {
      summary: {
        id: 'knw-1',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'بروشور Palm Crest East 2026',
        description: 'مراحل المشروع ومواعيد التسليم ونظام التقسيط على 8 سنين.',
        category: KnowledgeCategory.ProjectBrochure,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.PublicApprovedBrokerages,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: true,
        languageCode: 'both',
        tagsCsv: 'بروشور، القاهرة الجديدة، تقسيط',
        faqQuestion: 'المقدم كام والتسليم إمتى في Palm Crest East؟',
        faqAnswerPreview: 'مقدم 10%، وتقسيط متساوي على 8 سنين، والتسليم آخر 2028، ووديعة الصيانة 8%.',
        currentVersionNumber: 2,
        currentFileName: 'Palm-Crest-East-Official-Brochure-v2.pdf',
        currentContentType: 'application/pdf',
        currentFileSizeBytes: 3_420_000,
        hasVerifiedFile: true,
        publishedAtUtc: ago(48),
        createdAtUtc: ago(96),
        updatedAtUtc: ago(12),
      },
      faqAnswer: 'مقدم 10%، وقسط كل 3 شهور على 8 سنين من غير فوايد. التسليم آخر 2028، ووديعة الصيانة 8% قبل الاستلام بـ6 شهور.',
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: ago(-1),
      versions: [
        {
          id: 'kver-2',
          versionNumber: 2,
          changeNote: 'التقسيط بقى 8 سنين',
          fileName: 'Palm-Crest-East-Official-Brochure-v2.pdf',
          contentType: 'application/pdf',
          fileSizeBytes: 3_420_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'كريم المصري',
          publishedAtUtc: ago(12),
        },
        {
          id: 'kver-1',
          versionNumber: 1,
          changeNote: 'أول نسخة من البروشور',
          fileName: 'Palm-Crest-East-Brochure-v1.pdf',
          contentType: 'application/pdf',
          fileSizeBytes: 2_980_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'كريم المصري',
          publishedAtUtc: ago(96),
        },
      ],
      rowVersion: 'AQ==',
    },
    {
      summary: {
        id: 'knw-2',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'أسعار فيلات البحيرة لشركاء VIP',
        description: 'أسعار الفيلات قبل الطرح، لشركاء VIP بس.',
        category: KnowledgeCategory.PriceList,
        projectId: 'p-palm-crest',
        projectName: 'Palm Crest East',
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.MyVipPartnersOnly,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: true,
        languageCode: 'both',
        tagsCsv: 'فيلات، أسعار',
        faqQuestion: 'الفيلات عليها خصم الـ5%؟',
        faqAnswerPreview: 'أيوه، لو الحجز تم خلال 14 يوم.',
        currentVersionNumber: 1,
        currentFileName: 'VIP-Lagoon-Villas-Prices-v1.xlsx',
        currentContentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        currentFileSizeBytes: 412_000,
        hasVerifiedFile: true,
        publishedAtUtc: ago(18),
        createdAtUtc: ago(18),
        updatedAtUtc: ago(18),
      },
      faqAnswer: 'أيوه، لو الحجز تم خلال 14 يوم، ومعاه أولوية في الوحدات الناصية.',
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: ago(-1),
      versions: [
        {
          id: 'kver-3',
          versionNumber: 1,
          changeNote: 'أسعار المرحلة التانية',
          fileName: 'VIP-Lagoon-Villas-Prices-v1.xlsx',
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          fileSizeBytes: 412_000,
          isFileVerified: true,
          textContentSnapshot: null,
          uploadedByDisplayName: 'كريم المصري',
          publishedAtUtc: ago(18),
        },
      ],
      rowVersion: 'AQ==',
    },
    {
      summary: {
        id: 'knw-3',
        developerTenantId: 'c-palm-crest',
        developerName: 'Palm Crest Developments',
        title: 'حدود التفاوض لفريق المبيعات',
        description: 'الخصم والتقسيط المسموح بيه لكل موظف. مابيظهرش لشركات التسويق.',
        category: KnowledgeCategory.SalesGuideline,
        projectId: null,
        projectName: null,
        unitId: null,
        unitCode: null,
        visibilityMode: KnowledgeVisibilityMode.InternalOnly,
        status: KnowledgeDocumentStatus.Active,
        isAiSourceEnabled: false,
        languageCode: 'en',
        tagsCsv: 'داخلي، تفاوض',
        faqQuestion: 'أقصى خصم من غير موافقة المدير المالي؟',
        faqAnswerPreview: 'لحد 2% بموافقة مدير المبيعات.',
        currentVersionNumber: 1,
        currentFileName: null,
        currentContentType: null,
        currentFileSizeBytes: null,
        hasVerifiedFile: false,
        publishedAtUtc: ago(72),
        createdAtUtc: ago(72),
        updatedAtUtc: ago(72),
      },
      faqAnswer: 'لحد 2% بموافقة مدير المبيعات. أكتر من كده محتاج موافقة مكتوبة من المدير المالي.',
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: null,
      versions: [
        {
          id: 'kver-4',
          versionNumber: 1,
          changeNote: 'أول نسخة',
          fileName: null,
          contentType: null,
          fileSizeBytes: null,
          isFileVerified: true,
          textContentSnapshot: 'حدود التفاوض الداخلية.',
          uploadedByDisplayName: 'كريم المصري',
          publishedAtUtc: ago(72),
        },
      ],
      rowVersion: 'AQ==',
    },
  ];
}

let docs: KnowledgeDocumentDetail[] = createInitialDocs();

export function handleSampleKnowledgeAndReports(
  method: string,
  path: string,
  url: URL,
  state: SampleState,
  body: Record<string, unknown>,
): Response | null {
  const isDeveloper = state.persona === 'developer';
  const isBrokerage = state.persona === 'brokerage';

  // ===== Knowledge Center =====
  if (path === '/knowledge/developer/documents' && method === 'GET') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const filtered = filterDocs(docs, url);
    return json({ items: filtered.map((d) => d.summary), page: 1, pageSize: 25, totalCount: filtered.length, hasNextPage: false });
  }

  if (path === '/knowledge/developer/documents' && method === 'POST') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const id = `knw-${Date.now()}`;
    const now = new Date().toISOString();
    const proj = state.projects.find((p) => p.id === body.projectId);
    const created: KnowledgeDocumentDetail = {
      summary: {
        id,
        developerTenantId: 'c-palm-crest',
        developerName: state.profile.companyName,
        title: String(body.title ?? 'مستند جديد'),
        description: body.description ? String(body.description) : null,
        category: Number(body.category ?? KnowledgeCategory.ProjectBrochure) as KnowledgeDocumentDetail['summary']['category'],
        projectId: proj?.id ?? null,
        projectName: proj?.name ?? null,
        unitId: null,
        unitCode: null,
        visibilityMode: Number(body.visibilityMode ?? KnowledgeVisibilityMode.PublicApprovedBrokerages) as KnowledgeDocumentDetail['summary']['visibilityMode'],
        status: Number(body.initialStatus ?? KnowledgeDocumentStatus.Active) as KnowledgeDocumentDetail['summary']['status'],
        isAiSourceEnabled: Boolean(body.isAiSourceEnabled),
        languageCode: String(body.languageCode ?? 'both'),
        tagsCsv: body.tagsCsv ? String(body.tagsCsv) : null,
        faqQuestion: body.faqQuestion ? String(body.faqQuestion) : null,
        faqAnswerPreview: body.faqAnswer ? String(body.faqAnswer).slice(0, 200) : null,
        currentVersionNumber: body.faqAnswer ? 1 : 0,
        currentFileName: null,
        currentContentType: null,
        currentFileSizeBytes: null,
        hasVerifiedFile: false,
        publishedAtUtc: now,
        createdAtUtc: now,
        updatedAtUtc: now,
      },
      faqAnswer: body.faqAnswer ? String(body.faqAnswer) : null,
      currentDownloadUrl: null,
      currentDownloadExpiresAtUtc: null,
      versions: body.faqAnswer
        ? [{
            id: `kver-${Date.now()}`,
            versionNumber: 1,
            changeNote: 'أول نسخة',
            fileName: null,
            contentType: null,
            fileSizeBytes: null,
            isFileVerified: true,
            textContentSnapshot: String(body.faqAnswer),
            uploadedByDisplayName: 'كريم المصري',
            publishedAtUtc: now,
          }]
        : [],
      rowVersion: 'AQ==',
    };
    docs = [created, ...docs];
    return json(created, 201);
  }

  const devDocMatch = /^\/knowledge\/developer\/documents\/([^/]+)$/.exec(path);
  if (devDocMatch) {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const id = devDocMatch[1];
    const found = docs.find((d) => d.summary.id === id);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND');
    if (method === 'GET') return json(found);
    if (method === 'DELETE') {
      docs = docs.filter((d) => d.summary.id !== id);
      return done();
    }
  }

  const aiToggleMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/ai-source$/.exec(path);
  if (aiToggleMatch && method === 'PATCH') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const found = docs.find((d) => d.summary.id === aiToggleMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND');
    found.summary.isAiSourceEnabled = Boolean(body.isAiSourceEnabled);
    return json(found.summary);
  }

  const statusMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/status$/.exec(path);
  if (statusMatch && method === 'PATCH') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const found = docs.find((d) => d.summary.id === statusMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND');
    found.summary.status = Number(body.status) as KnowledgeDocumentDetail['summary']['status'];
    return json(found.summary);
  }

  const textRevMatch = /^\/knowledge\/developer\/documents\/([^/]+)\/versions\/text$/.exec(path);
  if (textRevMatch && method === 'POST') {
    if (!isDeveloper) return problem(403, 'DEVELOPER_ONLY');
    const found = docs.find((d) => d.summary.id === textRevMatch[1]);
    if (!found) return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND');
    const nextVer = found.summary.currentVersionNumber + 1;
    const now = new Date().toISOString();
    found.summary.currentVersionNumber = nextVer;
    found.faqAnswer = String(body.faqAnswer ?? '');
    found.summary.faqAnswerPreview = found.faqAnswer.slice(0, 200);
    if (body.faqQuestion) found.summary.faqQuestion = String(body.faqQuestion);
    found.versions.unshift({
      id: `kver-${Date.now()}`,
      versionNumber: nextVer,
      changeNote: String(body.changeNote ?? `v${nextVer}`),
      fileName: null,
      contentType: null,
      fileSizeBytes: null,
      isFileVerified: true,
      textContentSnapshot: found.faqAnswer,
      uploadedByDisplayName: 'كريم المصري',
      publishedAtUtc: now,
    });
    return json(found);
  }

  if (path === '/knowledge/library' && method === 'GET') {
    const visible = isDeveloper
      ? docs
      : docs.filter(
          (d) =>
            d.summary.status === KnowledgeDocumentStatus.Active &&
            d.summary.visibilityMode !== KnowledgeVisibilityMode.InternalOnly,
        );
    const filtered = filterDocs(visible, url);
    return json({ items: filtered.map((d) => d.summary), page: 1, pageSize: 25, totalCount: filtered.length, hasNextPage: false });
  }

  const libDocMatch = /^\/knowledge\/library\/([^/]+)$/.exec(path);
  if (libDocMatch && method === 'GET') {
    const found = docs.find((d) => d.summary.id === libDocMatch[1]);
    if (
      !found ||
      (isBrokerage &&
        (found.summary.visibilityMode === KnowledgeVisibilityMode.InternalOnly ||
          found.summary.status !== KnowledgeDocumentStatus.Active))
    ) {
      return problem(404, 'KNOWLEDGE_DOC_NOT_FOUND');
    }
    return json(found);
  }

  const dlMatch = /^\/knowledge\/library\/([^/]+)\/download$/.exec(path);
  if (dlMatch && method === 'GET') {
    const found = docs.find((d) => d.summary.id === dlMatch[1]);
    if (!found || !found.summary.hasVerifiedFile) {
      return problem(404, 'KNOWLEDGE_FILE_NOT_FOUND');
    }
    return json({
      documentId: found.summary.id,
      versionNumber: found.summary.currentVersionNumber,
      fileName: found.summary.currentFileName ?? 'brochure.pdf',
      contentType: found.summary.currentContentType ?? 'application/pdf',
      fileSizeBytes: found.summary.currentFileSizeBytes,
      downloadUrl: pdfUrl(found.summary.projectName ?? 'Palm Crest Developments'),
      expiresAtUtc: ago(-1),
    });
  }

  if (path.startsWith('/reports/')) {
    const active = docs.filter((d) => d.summary.status === KnowledgeDocumentStatus.Active);
    const count = (...modes: number[]) => docs.filter((d) => modes.includes(d.summary.visibilityMode)).length;
    const developer = () => developerReport(url, state, {
      totalDocuments: docs.length,
      activeDocuments: active.length,
      aiEnabledDocuments: active.filter((d) => d.summary.isAiSourceEnabled).length,
      publicDocuments: count(KnowledgeVisibilityMode.PublicApprovedBrokerages),
      vipRestrictedDocuments: count(KnowledgeVisibilityMode.MyVipPartnersOnly, KnowledgeVisibilityMode.PlatformVipOnly),
      internalOnlyDocuments: count(KnowledgeVisibilityMode.InternalOnly),
    });
    const brokerage = () => brokerageReport(url, state, active.length - count(KnowledgeVisibilityMode.InternalOnly));
    if (path === '/reports/developer') return isDeveloper ? json(developer()) : problem(403, 'ACCESS_FORBIDDEN');
    if (path === '/reports/brokerage') return isBrokerage ? json(brokerage()) : problem(403, 'ACCESS_FORBIDDEN');
    if (path === '/reports/export') {
      return new Response(reportCsv(isDeveloper ? developer() : brokerage()), {
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="yallabroker-report.csv"' },
      });
    }
  }

  return null;
}

function filterDocs(items: KnowledgeDocumentDetail[], url: URL) {
  const cat = url.searchParams.get('category');
  const vis = url.searchParams.get('visibilityMode');
  const aiOnly = url.searchParams.get('aiSourceOnly');
  const search = url.searchParams.get('search')?.toLowerCase().trim();
  return items.filter((d) => {
    if (cat && String(d.summary.category) !== cat) return false;
    if (vis && String(d.summary.visibilityMode) !== vis) return false;
    if (aiOnly === 'true' && !d.summary.isAiSourceEnabled) return false;
    if (
      search &&
      !d.summary.title.toLowerCase().includes(search) &&
      !(d.summary.projectName?.toLowerCase().includes(search)) &&
      !(d.summary.tagsCsv?.toLowerCase().includes(search))
    ) {
      return false;
    }
    return true;
  });
}
