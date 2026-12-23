import {
  ActorType,
  CatalogAssetOwnerKind,
  CatalogAssetRole,
  CompanyStatus,
  CompanyType,
  DataScope,
  GOEIC_DOCUMENT,
  InvitationStatus,
  MembershipStatus,
  PostStatus,
  PostType,
  ProjectStatus,
  ProjectType,
  UnitStatus,
  VisibilityMode,
  VisibilityTargetKind,
  type CatalogAsset,
  type CompanyDetail,
  type CurrentUser,
  type DeveloperProfile,
  type DocumentRequirement,
  type Invitation,
  type MemberDetail,
  type PermissionItem,
  type Post,
  type Project,
  type Role,
  type TeamGroup,
  type Unit,
  type UnitHistory,
  type UnitOffer,
  type VipPartner,
  type VisibilityGrant,
} from '@yallabroker/core';
import { ago, ahead, countUnits, markDealUnits, seedMarketDevelopers, seedOwnInventory, type MarketDeveloper } from './seed';
import { PINTEREST_ARCHITECTURE } from '../spatial/demoMedia';

/** Sample companies and people for a build without a server (VITE_SAMPLE_DATA=true). Other builds leave this folder out. */

export type SamplePersona = 'developer' | 'brokerage' | 'admin';


export const SAMPLE_USERS: Record<SamplePersona, CurrentUser> = {
  developer: {
    userId: 'u-dev-owner',
    email: 'developer@yallabroker.example',
    fullName: 'كريم المصري',
    actorType: ActorType.CompanyEmployee,
    companyId: 'c-palm-crest',
    companyName: 'Palm Crest Developments',
    companyType: CompanyType.Developer,
    companyStatus: CompanyStatus.Approved,
    isCompanyOwner: true,
    isPlatformVip: false,
    platformRole: null,
    emailConfirmed: true,
    mfaEnabled: true,
  },
  brokerage: {
    userId: 'u-brk-owner',
    email: 'broker.vip@yallabroker.example',
    fullName: 'سلمى منصور',
    actorType: ActorType.CompanyEmployee,
    companyId: 'c-nile-horizon',
    companyName: 'Nile Horizon Properties',
    companyType: CompanyType.Brokerage,
    companyStatus: CompanyStatus.Approved,
    isCompanyOwner: true,
    isPlatformVip: true,
    platformRole: null,
    emailConfirmed: true,
    mfaEnabled: true,
  },
  admin: {
    userId: 'u-super-admin',
    email: 'admin@yallabroker.example',
    fullName: 'سارة محمود',
    actorType: ActorType.PlatformAdmin,
    companyId: null,
    companyName: null,
    companyType: CompanyType.Platform,
    companyStatus: null,
    isCompanyOwner: false,
    isPlatformVip: false,
    platformRole: 'المدير العام',
    emailConfirmed: true,
    mfaEnabled: true,
  },
};

export const SAMPLE_PERMISSIONS: PermissionItem[] = [
  { key: 'company.profile.view', module: 'company', displayNameEn: 'View Company Profile', displayNameAr: 'عرض ملف الشركة' },
  { key: 'company.profile.edit', module: 'company', displayNameEn: 'Edit Company Profile', displayNameAr: 'تعديل ملف الشركة' },
  { key: 'billing.manage', module: 'billing', displayNameEn: 'Manage Subscription & Payments', displayNameAr: 'إدارة الاشتراك والمدفوعات' },
  { key: 'team.view', module: 'team', displayNameEn: 'View Team Members', displayNameAr: 'عرض الموظفين' },
  { key: 'team.invite', module: 'team', displayNameEn: 'Invite Employees', displayNameAr: 'دعوة الموظفين' },
  { key: 'audit.company.view', module: 'audit', displayNameEn: 'View Company Log', displayNameAr: 'عرض سجل الشركة' },
  { key: 'team.edit', module: 'team', displayNameEn: 'Edit Employees', displayNameAr: 'تعديل الموظفين' },
  { key: 'team.deactivate', module: 'team', displayNameEn: 'Deactivate Employees', displayNameAr: 'تعطيل وتفعيل الموظفين' },
  { key: 'team.delete', module: 'team', displayNameEn: 'Delete Employees', displayNameAr: 'حذف الموظفين' },
  { key: 'team.activity.view', module: 'team', displayNameEn: 'View Employee Activity', displayNameAr: 'عرض نشاط الموظفين' },
  { key: 'roles.view', module: 'roles', displayNameEn: 'View Roles', displayNameAr: 'عرض الأدوار' },
  { key: 'roles.create', module: 'roles', displayNameEn: 'Create Custom Roles', displayNameAr: 'إنشاء أدوار مخصصة' },
  { key: 'roles.edit', module: 'roles', displayNameEn: 'Edit Roles', displayNameAr: 'تعديل الأدوار' },
  { key: 'roles.delete', module: 'roles', displayNameEn: 'Delete Roles', displayNameAr: 'حذف الأدوار' },
  { key: 'roles.assign_permissions', module: 'roles', displayNameEn: 'Assign Permissions & Overrides', displayNameAr: 'إسناد الصلاحيات والاستثناءات' },
  { key: 'projects.view', module: 'projects', displayNameEn: 'View Projects', displayNameAr: 'عرض المشروعات' },
  { key: 'projects.create', module: 'projects', displayNameEn: 'Create Projects', displayNameAr: 'إنشاء المشروعات' },
  { key: 'projects.edit', module: 'projects', displayNameEn: 'Edit Projects', displayNameAr: 'تعديل المشروعات' },
  { key: 'projects.delete', module: 'projects', displayNameEn: 'Delete Projects', displayNameAr: 'حذف المشروعات' },
  { key: 'projects.publish', module: 'projects', displayNameEn: 'Publish Projects', displayNameAr: 'نشر المشروعات' },
  { key: 'units.view', module: 'units', displayNameEn: 'View Units', displayNameAr: 'عرض الوحدات' },
  { key: 'units.create', module: 'units', displayNameEn: 'Create Units', displayNameAr: 'إضافة الوحدات' },
  { key: 'units.edit', module: 'units', displayNameEn: 'Edit Units', displayNameAr: 'تعديل الوحدات' },
  { key: 'units.delete', module: 'units', displayNameEn: 'Delete Units', displayNameAr: 'حذف الوحدات' },
  { key: 'units.price.edit', module: 'units', displayNameEn: 'Edit Unit Prices', displayNameAr: 'تعديل أسعار الوحدات' },
  { key: 'units.export', module: 'units', displayNameEn: 'Export Units', displayNameAr: 'تصدير الوحدات' },
  { key: 'units.price.approve', module: 'units', displayNameEn: 'Approve Big Price Drops', displayNameAr: 'الموافقة على الخصومات الكبيرة' },
  { key: 'units.status.edit', module: 'units', displayNameEn: 'Change Unit Status', displayNameAr: 'تغيير حالة الوحدة' },
  { key: 'units.offers.manage', module: 'units', displayNameEn: 'Manage Special Offers', displayNameAr: 'إدارة العروض الخاصة' },
  { key: 'units.import_ai', module: 'units', displayNameEn: 'Smart AI Price Sheet Import', displayNameAr: 'استيراد شيت الأسعار الذكي' },
  { key: 'visibility.manage_mode', module: 'visibility', displayNameEn: 'Manage Visibility Modes', displayNameAr: 'إدارة خصوصية المخزون' },
  { key: 'visibility.vip_partners.manage', module: 'visibility', displayNameEn: 'Manage VIP Partners', displayNameAr: 'إدارة شركاء VIP' },
  { key: 'visibility.early_access.toggle', module: 'visibility', displayNameEn: 'Toggle إطلاق مبكر', displayNameAr: 'تفعيل الإطلاق المبكر VIP' },
  { key: 'posts.view', module: 'posts', displayNameEn: 'View Posts', displayNameAr: 'عرض المنشورات' },
  { key: 'posts.create', module: 'posts', displayNameEn: 'Create Posts', displayNameAr: 'إنشاء المنشورات' },
  { key: 'posts.edit', module: 'posts', displayNameEn: 'Edit Posts', displayNameAr: 'تعديل المنشورات' },
  { key: 'posts.delete', module: 'posts', displayNameEn: 'Delete Posts', displayNameAr: 'حذف المنشورات' },
  { key: 'posts.publish', module: 'posts', displayNameEn: 'Publish Posts', displayNameAr: 'نشر المنشورات' },
  { key: 'posts.whatsapp_broadcast', module: 'posts', displayNameEn: 'WhatsApp Update Broadcast', displayNameAr: 'تجهيز رسالة واتساب' },
  { key: 'marketplace.view', module: 'marketplace', displayNameEn: 'Explore Marketplace', displayNameAr: 'تصفح السوق العقاري' },
  { key: 'marketplace.follow.manage', module: 'marketplace', displayNameEn: 'Follow Developers', displayNameAr: 'متابعة المطورين' },
  { key: 'marketplace.saved.manage', module: 'marketplace', displayNameEn: 'Save Projects & Units', displayNameAr: 'حفظ المشروعات والوحدات' },
  { key: 'marketplace.share_card', module: 'marketplace', displayNameEn: 'Share Clean Buyer Card', displayNameAr: 'مشاركة كارت العميل' },
  { key: 'chat.view', module: 'chat', displayNameEn: 'View Live Conversations', displayNameAr: 'عرض المحادثات' },
  { key: 'chat.takeover', module: 'chat', displayNameEn: 'Human Takeover from AI', displayNameAr: 'استلام المحادثة من المساعد الذكي' },
  { key: 'chat.reply', module: 'chat', displayNameEn: 'Reply in Conversations', displayNameAr: 'الرد في المحادثات' },
  { key: 'chat.handback', module: 'chat', displayNameEn: 'Handback Conversation to AI', displayNameAr: 'إعادة المحادثة للمساعد الذكي' },
  { key: 'chat.close', module: 'chat', displayNameEn: 'Close Conversations', displayNameAr: 'إغلاق المحادثات' },
  { key: 'chat.agent_settings.manage', module: 'chat', displayNameEn: 'Manage AI Agent Settings', displayNameAr: 'إعدادات المساعد الذكي' },
  { key: 'broker_chat.view', module: 'broker_chat', displayNameEn: 'View Brokerage Chats', displayNameAr: 'عرض محادثات المطورين' },
  { key: 'broker_chat.send', module: 'broker_chat', displayNameEn: 'Send Messages to Developers/AI', displayNameAr: 'إرسال رسائل للمطورين والـAI' },
  { key: 'leads.view', module: 'leads', displayNameEn: 'View Incoming Leads (CIL)', displayNameAr: 'عرض العملاء المسجلين' },
  { key: 'leads.create', module: 'leads', displayNameEn: 'Register Leads', displayNameAr: 'تسجيل عملاء جدد' },
  { key: 'leads.edit', module: 'leads', displayNameEn: 'Edit & Add Lead Notes', displayNameAr: 'تعديل وإضافة ملاحظات العملاء' },
  { key: 'leads.delete', module: 'leads', displayNameEn: 'Archive Leads', displayNameAr: 'أرشفة العملاء' },
  { key: 'leads.approve', module: 'leads', displayNameEn: 'Accept Incoming Leads', displayNameAr: 'قبول العملاء' },
  { key: 'leads.reject', module: 'leads', displayNameEn: 'Reject Incoming Leads', displayNameAr: 'رفض العملاء' },
  { key: 'leads.assign', module: 'leads', displayNameEn: 'Assign Leads to Staff', displayNameAr: 'تعيين الموظف المسؤول' },
  { key: 'leads.rules.manage', module: 'leads', displayNameEn: 'Set Client Protection & Answer Time', displayNameAr: 'تحديد مدة حماية العميل ومهلة الرد' },
  { key: 'deals.view', module: 'deals', displayNameEn: 'View Deals', displayNameAr: 'عرض الصفقات' },
  { key: 'deals.create', module: 'deals', displayNameEn: 'Convert Leads & Create Deals', displayNameAr: 'تحويل العملاء وإنشاء صفقات' },
  { key: 'deals.edit', module: 'deals', displayNameEn: 'Edit Deals & Notes', displayNameAr: 'تعديل الصفقات والملاحظات' },
  { key: 'deals.status.manage', module: 'deals', displayNameEn: 'Manage Deal Stages & Unit Lock', displayNameAr: 'إدارة مراحل الصفقة وقفل الوحدات' },
  { key: 'deals.documents.manage', module: 'deals', displayNameEn: 'Upload Deal Documents', displayNameAr: 'رفع مستندات الصفقات' },
  { key: 'pipeline.leads.view', module: 'pipeline', displayNameEn: 'View My Business Pipeline', displayNameAr: 'عرض خط أعمالي' },
  { key: 'pipeline.leads.create', module: 'pipeline', displayNameEn: 'Register Client (CIL)', displayNameAr: 'تسجيل عميل جديد (CIL)' },
  { key: 'pipeline.leads.edit_allowed', module: 'pipeline', displayNameEn: 'Edit Allowed Lead Fields', displayNameAr: 'تعديل بيانات العميل المسموح بها' },
  { key: 'pipeline.leads.notes.add', module: 'pipeline', displayNameEn: 'Add Pipeline Follow-up Notes', displayNameAr: 'إضافة ملاحظات متابعة' },
  { key: 'pipeline.clients.move', module: 'pipeline', displayNameEn: 'Move Clients Between Employees', displayNameAr: 'نقل العملاء بين الموظفين' },
  { key: 'pipeline.deals.view', module: 'pipeline', displayNameEn: 'View My Deals', displayNameAr: 'عرض صفقاتي' },
  { key: 'pipeline.commissions.view', module: 'pipeline', displayNameEn: 'View Disclosed Commissions', displayNameAr: 'عرض العمولات المعلنة' },
  { key: 'commissions.view', module: 'commissions', displayNameEn: 'View Commissions', displayNameAr: 'عرض العمولات' },
  { key: 'commissions.plans.manage', module: 'commissions', displayNameEn: 'Manage Commission Plans & Rules', displayNameAr: 'إدارة خطط وقواعد العمولات' },
  { key: 'commissions.records.create', module: 'commissions', displayNameEn: 'Create Commission Records', displayNameAr: 'إنشاء سجلات العمولات' },
  { key: 'commissions.approve', module: 'commissions', displayNameEn: 'Approve Commissions', displayNameAr: 'اعتماد العمولات' },
  { key: 'commissions.payments.manage', module: 'commissions', displayNameEn: 'Record Commission Payments', displayNameAr: 'تسجيل دفعات العمولات' },
  { key: 'commissions.export', module: 'commissions', displayNameEn: 'Export Commissions CSV', displayNameAr: 'تصدير العمولات CSV' },
  { key: 'knowledge.view', module: 'knowledge', displayNameEn: 'View Knowledge Center', displayNameAr: 'عرض مركز المعرفة' },
  { key: 'knowledge.create', module: 'knowledge', displayNameEn: 'Add Knowledge Items', displayNameAr: 'إضافة ملفات مركز المعرفة' },
  { key: 'knowledge.edit', module: 'knowledge', displayNameEn: 'Edit & Version Knowledge', displayNameAr: 'تعديل وإصدارات مركز المعرفة' },
  { key: 'knowledge.delete', module: 'knowledge', displayNameEn: 'Delete Knowledge Items', displayNameAr: 'حذف ملفات مركز المعرفة' },
  { key: 'knowledge.ai_sources.manage', module: 'knowledge', displayNameEn: 'Manage AI Knowledge Sources', displayNameAr: 'إدارة مصادر المساعد الذكي' },
  { key: 'reports.view', module: 'reports', displayNameEn: 'View Enterprise Reports', displayNameAr: 'عرض التقارير والتحليلات' },
  { key: 'reports.export', module: 'reports', displayNameEn: 'Export Audited CSV Reports', displayNameAr: 'تصدير التقارير CSV بأمان' },
];

export const ADMIN_PERMISSIONS = [
  'platform.companies.view',
  'platform.companies.verify',
  'platform.companies.approve',
  'platform.companies.reject',
  'platform.companies.suspend',
  'platform.companies.vip_badge.manage',
  'platform.verification_docs.manage',
  'platform.communities.view',
  'platform.communities.create',
  'platform.communities.edit',
  'platform.communities.delete',
  'platform.communities.pin',
  'platform.posts.view',
  'platform.posts.moderate_delete',
  'platform.announcements.manage',
  'platform.campaigns.view',
  'platform.campaigns.create',
  'platform.campaigns.edit',
  'platform.campaigns.activate_stop',
  'platform.campaigns.analytics.view',
  'platform.campaigns.antispam.manage',
  'platform.users.view',
  'platform.users.manage',
  'platform.roles.manage',
  'platform.analytics.view',
  'platform.settings.manage',
  'platform.webhooks_dlq.manage',
  'platform.jobs.view',
  'platform.logs.view',
  'platform.audit.view',
  'platform.support.manage',
  'platform.billing.view',
  'platform.billing.manage',
  'platform.projects.hide',
];

export interface SampleState {
  persona: SamplePersona;
  profile: DeveloperProfile;
  projects: Project[];
  units: Unit[];
  /** Projects that only brokers see, from other developers. */
  market: MarketDeveloper[];
  histories: Record<string, UnitHistory>;
  partners: VipPartner[];
  grants: VisibilityGrant[];
  posts: Post[];
  offers: UnitOffer[];
  assets: CatalogAsset[];
  companies: CompanyDetail[];
  requirements: DocumentRequirement[];
  roles: Role[];
  members: MemberDetail[];
  invitations: Invitation[];
  groups: TeamGroup[];
}

const MORE: [id: string, name: string, type: number, status: number, person: string, hours: number][] = [
  ['c-zayed-homes', 'Zayed Homes Realty', CompanyType.Brokerage, CompanyStatus.Approved, 'مها سامي', 900],
  ['c-lotus', 'Lotus Heights', CompanyType.Developer, CompanyStatus.Approved, 'هاني عزيز', 1_400],
  ['c-marina', 'Marina Homes', CompanyType.Developer, CompanyStatus.Approved, 'رامي نصر', 1_100],
  ['c-blue-key', 'Blue Key', CompanyType.Brokerage, CompanyStatus.UnderReview, 'إسلام جابر', 27],
  ['c-delta', 'Delta Homes', CompanyType.Brokerage, CompanyStatus.Suspended, 'ماجد سعد', 2_000],
];

const moreCompanies = (requirements: DocumentRequirement[]): CompanyDetail[] =>
  MORE.map(([id, name, companyType, status, contactPersonName, hours], index) => ({
    id, name, legalName: `${name} LLC`, companyType, status, commercialRegisterNo: `CR-EG-55${index}210`, taxCardNo: `TX-70${index}-114-220`,
    goeicRegistryNo: companyType === CompanyType.Brokerage ? `GOEIC-2026-33${index}1` : null, officialEmail: `info@${id.slice(2)}.example`, phoneNumber: `+20100222334${index}`,
    address: 'القاهرة', contactPersonName, isPlatformVip: false, uploadedDocumentsCount: 3, createdAtUtc: ago(hours), rejectionReason: null,
    suspensionReason: status === CompanyStatus.Suspended ? 'السجل التجاري انتهى ومحتاج يتجدد.' : null,
    requirements: requirements.filter((item) => item.companyType === companyType),
    documents: requirements.filter((item) => item.companyType === companyType).map((item) => ({
      id: `${id}-${item.id}`, documentCode: item.documentCode, originalFileName: `${item.documentCode.toLowerCase()}.pdf`, contentType: 'application/pdf',
      fileSizeBytes: 240_000, verificationStatus: 1, uploadedAtUtc: ago(hours), signedDownloadUrl: null,
    })),
    missingRequiredDocumentCodes: [],
  }));

export function createInitialSampleState(): SampleState {
  const requirements: DocumentRequirement[] = [
    {
      id: 'req-1', countryCode: 'EG', companyType: CompanyType.Developer, documentCode: 'COMMERCIAL_REGISTER',
      displayNameAr: 'السجل التجاري الحديث', displayNameEn: 'Commercial Register',
      descriptionAr: 'مستخرج حديث من السجل التجاري.', descriptionEn: 'Recent Commercial Register extract.',
      isRequired: true, isActive: true, displayOrder: 1, allowedMimeTypes: 'application/pdf,image/jpeg,image/png', maxFileSizeBytes: 10_485_760,
    },
    {
      id: 'req-2', countryCode: 'EG', companyType: CompanyType.Developer, documentCode: 'TAX_CARD',
      displayNameAr: 'البطاقة الضريبية', displayNameEn: 'Tax Card',
      descriptionAr: 'صورة سارية من البطاقة الضريبية.', descriptionEn: 'Valid corporate tax card.',
      isRequired: true, isActive: true, displayOrder: 2, allowedMimeTypes: 'application/pdf,image/jpeg,image/png', maxFileSizeBytes: 10_485_760,
    },
    {
      id: 'req-3', countryCode: 'EG', companyType: CompanyType.Brokerage, documentCode: GOEIC_DOCUMENT,
      displayNameAr: 'شهادة القيد بسجل الوسطاء (GOEIC)', displayNameEn: 'GOEIC Brokerage Registry Certificate',
      descriptionAr: 'شهادة القيد بسجل الوسطاء العقاريين بالهيئة العامة للرقابة على الصادرات والواردات.',
      descriptionEn: 'Official Egyptian GOEIC real estate brokerage registration certificate.',
      isRequired: true, isActive: true, displayOrder: 3, allowedMimeTypes: 'application/pdf,image/jpeg,image/png', maxFileSizeBytes: 10_485_760,
    },
  ];

  const projects: Project[] = [
    {
      id: 'p-palm-crest', name: 'Palm Crest East', type: ProjectType.Residential, city: 'القاهرة', district: 'القاهرة الجديدة',
      description: 'كمبوند سكني على 140 فدان في التجمع الخامس، فيه بحيرات وحديقة كبيرة في النص.',
      facilities: 'نادي، بحيرات، مدرسة دولية، منطقة محلات، أمن 24 ساعة',
      deliveryDate: '2028-12-01', downPaymentPercent: 10, installmentYears: 8, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 4, availableCount: 3, fromPrice: 7_900_000, rowVersion: 'v1', coverImageUrl: null,
    },
    {
      id: 'p-sidi-cove', name: 'Sidi Cove Ras El Hekma', type: ProjectType.Coastal, city: 'مطروح', district: 'الساحل الشمالي',
      description: 'شاليهات وفيلات مطلة مباشرة على البحر واللاجون في رأس الحكمة.',
      facilities: 'شاطئ خاص، مارينا، فندق، نادي شاطئ',
      deliveryDate: '2029-06-01', downPaymentPercent: 5, installmentYears: 9, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 2, availableCount: 2, fromPrice: 10_500_000, rowVersion: 'v1', coverImageUrl: null,
    },
    {
      id: 'p-crest-hub', name: 'Crest Business Hub', type: ProjectType.Administrative, city: 'الجيزة', district: 'الشيخ زايد',
      description: 'مكاتب وعيادات على وصلة دهشور مباشرة.',
      facilities: 'جراج تحت الأرض، قاعات اجتماعات، دخول بالكارت',
      deliveryDate: '2028-03-01', downPaymentPercent: 15, installmentYears: 7, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.SummaryOnly, earlyAccessEndsAtUtc: null, unitCount: 2, availableCount: 1, fromPrice: 9_200_000, rowVersion: 'v1', coverImageUrl: null,
    },
  ];

  const units = seedOwnInventory(projects);
  markDealUnits(units);

  const histories: Record<string, UnitHistory> = {
    'u-1': { prices: [{ oldPrice: 5_800_000, newPrice: units[0]?.price ?? 0, source: 2, changedAtUtc: ago(6) }], statuses: [] },
    'u-4': { prices: [], statuses: [{ oldStatus: UnitStatus.Available, newStatus: UnitStatus.Reserved, source: 1, changedAtUtc: ago(3) }] },
    'u-8': { prices: [], statuses: [{ oldStatus: UnitStatus.Reserved, newStatus: UnitStatus.Sold, source: 1, changedAtUtc: ago(28) }] },
  };

  const companies: CompanyDetail[] = [
    {
      id: 'c-palm-crest', name: 'Palm Crest Developments', legalName: 'Palm Crest Real Estate Development S.A.E.',
      companyType: CompanyType.Developer, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-104820',
      taxCardNo: 'TX-401-220-889', goeicRegistryNo: null, officialEmail: 'sales@palmcrest.example',
      phoneNumber: '+201001112233', address: 'التجمع الخامس، القاهرة الجديدة', contactPersonName: 'كريم المصري',
      isPlatformVip: false, uploadedDocumentsCount: 2, createdAtUtc: ago(120), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Developer), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-nile-horizon', name: 'Nile Horizon Properties', legalName: 'Nile Horizon Real Estate Brokerage LLC',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-229110',
      taxCardNo: 'TX-502-881-310', goeicRegistryNo: 'GOEIC-2026-4410', officialEmail: 'brokers@nilehorizon.example',
      phoneNumber: '+201112223344', address: 'الشيخ زايد، الجيزة', contactPersonName: 'سلمى منصور',
      isPlatformVip: true, uploadedDocumentsCount: 3, createdAtUtc: ago(96), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-cairo-key', name: 'Cairo Key Realty', legalName: 'Cairo Key Marketing LLC',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-338142',
      taxCardNo: 'TX-509-112-644', goeicRegistryNo: 'GOEIC-2026-7182', officialEmail: 'info@cairokey.example',
      phoneNumber: '+201223334455', address: 'المعادي، القاهرة', contactPersonName: 'عمر فوزي',
      isPlatformVip: false, uploadedDocumentsCount: 3, createdAtUtc: ago(72), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-red-sea', name: 'Red Sea Prime Brokers', legalName: 'Red Sea Prime Marketing S.A.E.',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Pending, commercialRegisterNo: 'CR-EG-449001',
      taxCardNo: 'TX-615-300-198', goeicRegistryNo: 'GOEIC-2026-9901', officialEmail: 'onboarding@redseaprime.example',
      phoneNumber: '+201554443322', address: 'العاصمة الإدارية الجديدة', contactPersonName: 'نادية حسن',
      isPlatformVip: false, uploadedDocumentsCount: 3, createdAtUtc: ago(4), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage),
      documents: [
        { id: 'doc-1', documentCode: 'COMMERCIAL_REGISTER', originalFileName: 'cr-redsea.pdf', contentType: 'application/pdf', fileSizeBytes: 245_000, verificationStatus: 1, uploadedAtUtc: ago(4), signedDownloadUrl: null },
        { id: 'doc-2', documentCode: GOEIC_DOCUMENT, originalFileName: 'goeic-cert-2026.pdf', contentType: 'application/pdf', fileSizeBytes: 312_000, verificationStatus: 1, uploadedAtUtc: ago(4), signedDownloadUrl: null },
      ],
      missingRequiredDocumentCodes: [],
    },
    ...moreCompanies(requirements),
  ];

  const allKeys = SAMPLE_PERMISSIONS.map((p) => p.key);
  const roles: Role[] = [
    { id: 'r-owner', name: 'Company Owner', isOwnerRole: true, description: 'بيشوف ويعمل كل حاجة في الشركة.', isSystemDefault: true, activeMembersCount: 1, permissions: allKeys },
    { id: 'r-sales-dir', name: 'Sales Director', isOwnerRole: false, description: 'المشروعات والوحدات والأسعار والعروض.', isSystemDefault: true, activeMembersCount: 1, permissions: ['projects.view', 'projects.edit', 'projects.publish', 'units.view', 'units.edit', 'units.price.edit', 'units.status.edit', 'units.offers.manage', 'units.import_ai', 'visibility.manage_mode', 'visibility.early_access.toggle', 'posts.view', 'posts.create', 'posts.publish', 'posts.whatsapp_broadcast', 'team.view'] },
    { id: 'r-marketing', name: 'Marketing Manager', isOwnerRole: false, description: 'صفحة الشركة والمنشورات والصور ورسايل واتساب.', isSystemDefault: true, activeMembersCount: 1, permissions: ['company.profile.view', 'company.profile.edit', 'posts.view', 'posts.create', 'posts.edit', 'posts.publish', 'posts.whatsapp_broadcast', 'projects.view'] },
  ];

  const members: MemberDetail[] = [
    {
      membershipId: 'm-1', userId: 'u-dev-owner', email: 'developer@yallabroker.example', fullName: 'كريم المصري',
      phoneNumber: '+201001112233', jobTitle: 'صاحب الشركة', teamId: 'g-1', teamName: 'مبيعات القاهرة الجديدة',
      dataScope: DataScope.Company, isCompanyOwner: true, status: MembershipStatus.Active, joinedAtUtc: ago(120),
      roles: [{ id: 'r-owner', name: 'Company Owner', isOwnerRole: true }], permissionOverrides: [], effectivePermissions: allKeys,
    },
    {
      membershipId: 'm-2', userId: 'u-sales-dir', email: 'tarek.nabil@palmcrest.example', fullName: 'طارق نبيل',
      phoneNumber: '+201094455661', jobTitle: 'مدير المبيعات', teamId: 'g-1', teamName: 'مبيعات القاهرة الجديدة',
      dataScope: DataScope.Company, isCompanyOwner: false, status: MembershipStatus.Active, joinedAtUtc: ago(80),
      roles: [{ id: 'r-sales-dir', name: 'Sales Director', isOwnerRole: false }], permissionOverrides: [], effectivePermissions: roles[1]?.permissions ?? [],
    },
    {
      membershipId: 'm-3', userId: 'u-mkt', email: 'hana.sherif@palmcrest.example', fullName: 'هنا شريف',
      phoneNumber: '+201028877112', jobTitle: 'مديرة التسويق', teamId: null, teamName: null,
      dataScope: DataScope.Own, isCompanyOwner: false, status: MembershipStatus.Active, joinedAtUtc: ago(48),
      roles: [{ id: 'r-marketing', name: 'Marketing Manager', isOwnerRole: false }], permissionOverrides: [], effectivePermissions: roles[2]?.permissions ?? [],
    },
    {
      membershipId: 'm-4', userId: 'u-sales-2', email: 'menna.adel@palmcrest.example', fullName: 'منة عادل',
      phoneNumber: '+201066612345', jobTitle: 'مسؤولة مبيعات', teamId: 'g-1', teamName: 'مبيعات القاهرة الجديدة',
      dataScope: DataScope.Team, isCompanyOwner: false, status: MembershipStatus.Active, joinedAtUtc: ago(30),
      roles: [{ id: 'r-sales-dir', name: 'Sales Director', isOwnerRole: false }], permissionOverrides: [], effectivePermissions: roles[1]?.permissions ?? [],
    },
  ];

  return {
    persona: 'developer',
    profile: {
      companyName: 'Palm Crest Developments',
      about: 'بنبني مشروعات سكنية وساحلية وإدارية في التجمع الخامس والشيخ زايد ورأس الحكمة.',
      website: 'https://palmcrest.example',
      phone: '+201001112233',
      email: 'sales@palmcrest.example',
    },
    projects: countUnits(projects, units),
    units,
    market: seedMarketDevelopers(),
    histories,
    partners: [{ brokerageId: 'c-nile-horizon', name: 'Nile Horizon Properties', isPlatformVip: true, addedAtUtc: ago(48) }],
    grants: [{ id: 'gr-1', targetKind: VisibilityTargetKind.Unit, targetId: 'u-2', brokerageId: 'c-cairo-key', brokerageName: 'Cairo Key Realty', isPlatformVip: false, grantedAtUtc: ago(12) }],
    posts: [
      {
        id: 'post-1', title: 'المرحلة التانية من Palm Crest East نزلت',
        body: 'وحدات جديدة بتطل على البحيرة، مقدم 10% وتقسيط لحد 8 سنين. الأسعار كلها على صفحة المشروع.',
        type: PostType.NewProject, status: PostStatus.Published, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null,
        projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: null, unitCode: null,
        scheduledForUtc: null, publishedAtUtc: ago(10), createdAtUtc: ago(12), rowVersion: 'pv1',
      },
      {
        id: 'post-2', title: 'بنتهاوس لشركات VIP قبل السوق بـ48 ساعة',
        body: 'الوحدة هتظهر لباقي الشركات بعد 48 ساعة.',
        type: PostType.SpecialOffer, status: PostStatus.Published, visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(36),
        projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: 'u-3', unitCode: 'PC-P801',
        scheduledForUtc: null, publishedAtUtc: ago(2), createdAtUtc: ago(2), rowVersion: 'pv2',
      },
      {
        id: 'post-3', title: 'شاليهات Sidi Cove بمقدم 5%', body: 'شاليهات متشطبة بالتكييف في رأس الحكمة، وتقسيط لحد 9 سنين.',
        type: PostType.SpecialOffer, status: PostStatus.Published, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null,
        projectId: 'p-sidi-cove', projectName: 'Sidi Cove Ras El Hekma', unitId: null, unitCode: null, scheduledForUtc: null, publishedAtUtc: ago(52), createdAtUtc: ago(53), rowVersion: 'pv3',
      },
      {
        id: 'post-4', title: 'مكاتب Crest Business Hub جاهزة للمعاينة', body: 'المعاينة كل يوم من 10 الصبح لـ6 بالليل. احجز ميعادك من المحادثة.',
        type: PostType.ProjectUpdate, status: PostStatus.Published, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null,
        projectId: 'p-crest-hub', projectName: 'Crest Business Hub', unitId: null, unitCode: null, scheduledForUtc: null, publishedAtUtc: ago(98), createdAtUtc: ago(99), rowVersion: 'pv4',
      },
    ],
    offers: [
      {
        id: 'off-1', projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: 'u-1', unitCode: 'PC-A101',
        title: 'خصم 5% على الحجز السريع', description: 'لكل حجز جديد الشهر ده.',
        discountPercent: 5, discountAmount: null, offerPrice: Math.round((units[0]?.price ?? 0) * 0.95), startsAtUtc: ago(24), endsAtUtc: ahead(240), isActive: true, createdAtUtc: ago(24),
      },
    ],
    assets: [
      {
        id: 'ast-profile-logo', ownerKind: CatalogAssetOwnerKind.CompanyProfile, ownerId: 'c-palm-crest', role: CatalogAssetRole.Logo,
        fileName: 'Palm-Crest-Architectural-Mark.jpg', contentType: 'image/jpeg', sizeBytes: 420_000, sortOrder: 0,
        signedUrl: PINTEREST_ARCHITECTURE.villaGlassPavilion, createdAtUtc: ago(48),
      },
      {
        id: 'ast-profile-cover', ownerKind: CatalogAssetOwnerKind.CompanyProfile, ownerId: 'c-palm-crest', role: CatalogAssetRole.Cover,
        fileName: 'Palm-Crest-Golden-Cover.jpg', contentType: 'image/jpeg', sizeBytes: 860_000, sortOrder: 1,
        signedUrl: PINTEREST_ARCHITECTURE.villaGoldenSunset, createdAtUtc: ago(48),
      },
      {
        id: 'ast-pc-1', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-palm-crest', role: CatalogAssetRole.Cover,
        fileName: 'Palm-Crest-East-Signature-Villa.jpg', contentType: 'image/jpeg', sizeBytes: 940_000, sortOrder: 0,
        signedUrl: PINTEREST_ARCHITECTURE.villaHeroTwilight, createdAtUtc: ago(24),
      },
      {
        id: 'ast-pc-2', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-palm-crest', role: CatalogAssetRole.GalleryImage,
        fileName: 'Palm-Crest-Residences-Warm-Facade.jpg', contentType: 'image/jpeg', sizeBytes: 810_000, sortOrder: 1,
        signedUrl: PINTEREST_ARCHITECTURE.compoundWarmLouvers, createdAtUtc: ago(23),
      },
      {
        id: 'ast-pc-3', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-palm-crest', role: CatalogAssetRole.GalleryImage,
        fileName: 'Palm-Crest-Penthouse-Interior.jpg', contentType: 'image/jpeg', sizeBytes: 790_000, sortOrder: 2,
        signedUrl: PINTEREST_ARCHITECTURE.interiorPenthouseCove, createdAtUtc: ago(22),
      },
      {
        id: 'ast-1', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-palm-crest', role: CatalogAssetRole.BrochurePdf,
        fileName: 'Palm-Crest-East-Brochure-2026.pdf', contentType: 'application/pdf', sizeBytes: 2_840_000, sortOrder: 3,
        signedUrl: '#pdf', createdAtUtc: ago(20),
      },
      {
        id: 'ast-sc-1', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-sidi-cove', role: CatalogAssetRole.Cover,
        fileName: 'Sidi-Cove-Coastal-Infinity-Pool.jpg', contentType: 'image/jpeg', sizeBytes: 910_000, sortOrder: 0,
        signedUrl: PINTEREST_ARCHITECTURE.coastalInfinitySea, createdAtUtc: ago(18),
      },
      {
        id: 'ast-sc-2', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-sidi-cove', role: CatalogAssetRole.GalleryImage,
        fileName: 'Sidi-Cove-Mediterranean-Lanterns.jpg', contentType: 'image/jpeg', sizeBytes: 870_000, sortOrder: 1,
        signedUrl: PINTEREST_ARCHITECTURE.coastalArchedLanterns, createdAtUtc: ago(18),
      },
      {
        id: 'ast-ch-1', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-crest-hub', role: CatalogAssetRole.Cover,
        fileName: 'Crest-Business-Hub-Atrium.jpg', contentType: 'image/jpeg', sizeBytes: 980_000, sortOrder: 0,
        signedUrl: PINTEREST_ARCHITECTURE.hubCurvedAtrium, createdAtUtc: ago(16),
      },
      {
        id: 'ast-ch-2', ownerKind: CatalogAssetOwnerKind.Project, ownerId: 'p-crest-hub', role: CatalogAssetRole.GalleryImage,
        fileName: 'Crest-Business-Hub-Plaza.jpg', contentType: 'image/jpeg', sizeBytes: 890_000, sortOrder: 1,
        signedUrl: PINTEREST_ARCHITECTURE.hubWhiteLedPlaza, createdAtUtc: ago(16),
      },
    ],
    companies,
    requirements,
    roles,
    members,
    invitations: [
      { id: 'inv-1', email: 'youssef.ali@palmcrest.example', fullName: 'يوسف علي', jobTitle: 'مسؤول مبيعات', roleName: 'Sales Director', status: InvitationStatus.Pending, expiresAtUtc: ahead(120) },
    ],
    groups: [
      { id: 'g-1', name: 'مبيعات القاهرة الجديدة', description: 'إطلاقات شرق القاهرة والتنسيق مع شركات التسويق', leaderMembershipId: 'm-2', membersCount: 2 },
    ],
  };
}
