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
import { PINTEREST_ARCHITECTURE } from '../spatial/demoMedia';

/**
 * TEMPORARY DEMO DATA FOR GITHUB PAGES PARTNER PREVIEW ONLY.
 * Excluded automatically from production server builds (requires VITE_GITHUB_DEMO=true).
 * Delete the `src/demo/` folder before final production release if desired.
 */

export type DemoPersona = 'developer' | 'brokerage' | 'admin';

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const ahead = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

export const DEMO_USERS: Record<DemoPersona, CurrentUser> = {
  developer: {
    userId: 'u-dev-owner',
    email: 'developer@demo.yallabroker.eg',
    fullName: 'Karim El-Masry',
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
    email: 'broker.vip@demo.yallabroker.eg',
    fullName: 'Salma Mansour',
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
    email: 'admin@yallabroker.local',
    fullName: 'Platform Super Admin',
    actorType: ActorType.PlatformAdmin,
    companyId: null,
    companyName: null,
    companyType: CompanyType.Platform,
    companyStatus: null,
    isCompanyOwner: false,
    isPlatformVip: false,
    platformRole: 'Super Admin',
    emailConfirmed: true,
    mfaEnabled: true,
  },
};

export const DEMO_PERMISSIONS: PermissionItem[] = [
  { key: 'company.profile.view', module: 'company', displayNameEn: 'View Company Profile', displayNameAr: 'عرض ملف الشركة' },
  { key: 'company.profile.edit', module: 'company', displayNameEn: 'Edit Company Profile', displayNameAr: 'تعديل ملف الشركة' },
  { key: 'billing.manage', module: 'billing', displayNameEn: 'Manage Subscription & Payments', displayNameAr: 'إدارة الاشتراك والمدفوعات' },
  { key: 'team.view', module: 'team', displayNameEn: 'View Team Members', displayNameAr: 'عرض الموظفين' },
  { key: 'team.invite', module: 'team', displayNameEn: 'Invite Employees', displayNameAr: 'دعوة الموظفين' },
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
  { key: 'units.status.edit', module: 'units', displayNameEn: 'Change Unit Status', displayNameAr: 'تغيير حالة الوحدة' },
  { key: 'units.offers.manage', module: 'units', displayNameEn: 'Manage Special Offers', displayNameAr: 'إدارة العروض الخاصة' },
  { key: 'units.import_ai', module: 'units', displayNameEn: 'Smart AI Price Sheet Import', displayNameAr: 'استيراد شيت الأسعار الذكي' },
  { key: 'visibility.manage_mode', module: 'visibility', displayNameEn: 'Manage Visibility Modes', displayNameAr: 'إدارة خصوصية المخزون' },
  { key: 'visibility.vip_partners.manage', module: 'visibility', displayNameEn: 'Manage VIP Partners', displayNameAr: 'إدارة شركاء VIP' },
  { key: 'visibility.early_access.toggle', module: 'visibility', displayNameEn: 'Toggle VIP Early Access', displayNameAr: 'تفعيل الإطلاق المبكر VIP' },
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
  { key: 'deals.view', module: 'deals', displayNameEn: 'View Deals', displayNameAr: 'عرض الصفقات' },
  { key: 'deals.create', module: 'deals', displayNameEn: 'Convert Leads & Create Deals', displayNameAr: 'تحويل العملاء وإنشاء صفقات' },
  { key: 'deals.edit', module: 'deals', displayNameEn: 'Edit Deals & Notes', displayNameAr: 'تعديل الصفقات والملاحظات' },
  { key: 'deals.status.manage', module: 'deals', displayNameEn: 'Manage Deal Stages & Unit Lock', displayNameAr: 'إدارة مراحل الصفقة وقفل الوحدات' },
  { key: 'deals.documents.manage', module: 'deals', displayNameEn: 'Upload Deal Documents', displayNameAr: 'رفع مستندات الصفقات' },
  { key: 'pipeline.leads.view', module: 'pipeline', displayNameEn: 'View My Business Pipeline', displayNameAr: 'عرض خط أعمالي' },
  { key: 'pipeline.leads.create', module: 'pipeline', displayNameEn: 'Register Client (CIL)', displayNameAr: 'تسجيل عميل جديد (CIL)' },
  { key: 'pipeline.leads.edit_allowed', module: 'pipeline', displayNameEn: 'Edit Allowed Lead Fields', displayNameAr: 'تعديل بيانات العميل المسموح بها' },
  { key: 'pipeline.leads.notes.add', module: 'pipeline', displayNameEn: 'Add Pipeline Follow-up Notes', displayNameAr: 'إضافة ملاحظات متابعة' },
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
];

export interface DemoState {
  persona: DemoPersona;
  profile: DeveloperProfile;
  projects: Project[];
  units: Unit[];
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

export function createInitialDemoState(): DemoState {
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
      id: 'p-palm-crest', name: 'Palm Crest East', type: ProjectType.Residential, city: 'Cairo', district: 'New Cairo',
      description: 'كمبوند سكني متكامل على مساحة 140 فداناً بقلب التجمع الخامس مع لاجونز وحديقة مركزية.',
      facilities: 'Clubhouse, Lagoons, International School, Commercial Strip, 24/7 Security',
      deliveryDate: '2028-12-01', downPaymentPercent: 10, installmentYears: 8, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 4, availableCount: 3, fromPrice: 7_900_000, rowVersion: 'v1', coverImageUrl: null,
    },
    {
      id: 'p-sidi-cove', name: 'Sidi Cove Ras El Hekma', type: ProjectType.Coastal, city: 'Matrouh', district: 'North Coast',
      description: 'شاليهات وفيلات مطلة مباشرة على البحر واللاجون في رأس الحكمة.',
      facilities: 'Private Beach, Marina, Boutique Hotel, Beach Club',
      deliveryDate: '2029-06-01', downPaymentPercent: 5, installmentYears: 9, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, unitCount: 2, availableCount: 2, fromPrice: 10_500_000, rowVersion: 'v1', coverImageUrl: null,
    },
    {
      id: 'p-crest-hub', name: 'Crest Business Hub', type: ProjectType.Administrative, city: 'Giza', district: 'Sheikh Zayed',
      description: 'مكاتب إدارية وعيادات ذكية على وصلة دهشور مباشرة — وضع ملخص فقط لحماية عدد المخزون.',
      facilities: 'Underground Parking, Conference Halls, Smart Access',
      deliveryDate: '2028-03-01', downPaymentPercent: 15, installmentYears: 7, status: ProjectStatus.Published,
      visibilityMode: VisibilityMode.SummaryOnly, earlyAccessEndsAtUtc: null, unitCount: 2, availableCount: 1, fromPrice: 9_200_000, rowVersion: 'v1', coverImageUrl: null,
    },
  ];

  const units: Unit[] = [
    {
      id: 'u-1', projectId: 'p-palm-crest', projectName: 'Palm Crest East', code: 'PC-A101', type: 1, areaSqm: 165,
      bedrooms: 3, bathrooms: 3, floor: '2nd', view: 'Central Park', finishing: 'Semi-Finished', price: 7_900_000,
      downPayment: 790_000, description: 'شقة ناصية 3 غرف بإطلالة مباشرة على الحديقة المركزية.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, rowVersion: 'uv1', coverImageUrl: null,
    },
    {
      id: 'u-2', projectId: 'p-palm-crest', projectName: 'Palm Crest East', code: 'PC-V12', type: 2, areaSqm: 320,
      bedrooms: 5, bathrooms: 5, floor: 'Ground+1', view: 'Lagoon Front', finishing: 'Core & Shell', price: 24_500_000,
      downPayment: 2_450_000, description: 'فيلا مستقلة صف أول على اللاجون — لشركاء VIP فقط.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.MyVipPartnersOnly, earlyAccessEndsAtUtc: null, rowVersion: 'uv2', coverImageUrl: null,
    },
    {
      id: 'u-3', projectId: 'p-palm-crest', projectName: 'Palm Crest East', code: 'PC-PH04', type: 6, areaSqm: 240,
      bedrooms: 4, bathrooms: 4, floor: '4th+Roof', view: 'Panoramic Park', finishing: 'Fully Finished', price: 14_200_000,
      downPayment: 1_420_000, description: 'بنتهاوس إطلاق مبكر حصري لباقة VIP المنصة لمدة 48 ساعة.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(36), rowVersion: 'uv3', coverImageUrl: null,
    },
    {
      id: 'u-4', projectId: 'p-palm-crest', projectName: 'Palm Crest East', code: 'PC-A205', type: 1, areaSqm: 140,
      bedrooms: 2, bathrooms: 2, floor: '3rd', view: 'Garden', finishing: 'Semi-Finished', price: 6_400_000,
      downPayment: 640_000, description: 'تم حجزها بالفعل من خلال شركة تسويق معتمدة.', status: UnitStatus.Reserved,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, rowVersion: 'uv4', coverImageUrl: null,
    },
    {
      id: 'u-5', projectId: 'p-sidi-cove', projectName: 'Sidi Cove Ras El Hekma', code: 'SC-CH09', type: 8, areaSqm: 115,
      bedrooms: 2, bathrooms: 2, floor: '1st', view: 'Sea & Lagoon', finishing: 'Fully Finished + ACs', price: 10_500_000,
      downPayment: 525_000, description: 'شاليه بحري متشطب بالتكييفات.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null, rowVersion: 'uv5', coverImageUrl: null,
    },
    {
      id: 'u-6', projectId: 'p-sidi-cove', projectName: 'Sidi Cove Ras El Hekma', code: 'SC-V03', type: 2, areaSqm: 290,
      bedrooms: 4, bathrooms: 4, floor: 'Ground+1', view: 'Direct Sea', finishing: 'Fully Finished', price: 31_000_000,
      downPayment: 1_550_000, description: 'فيلا صف أول بحر مباشر — إطلاق مبكر 24 ساعة.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(18), rowVersion: 'uv6', coverImageUrl: null,
    },
    {
      id: 'u-7', projectId: 'p-crest-hub', projectName: 'Crest Business Hub', code: 'CB-O301', type: 9, areaSqm: 95,
      bedrooms: null, bathrooms: 1, floor: '3rd', view: 'Main Axis', finishing: 'Fully Finished', price: 9_200_000,
      downPayment: 1_380_000, description: 'مكتب إداري ناصية جاهز للتسليم.', status: UnitStatus.Available,
      visibilityMode: VisibilityMode.SummaryOnly, earlyAccessEndsAtUtc: null, rowVersion: 'uv7', coverImageUrl: null,
    },
    {
      id: 'u-8', projectId: 'p-crest-hub', projectName: 'Crest Business Hub', code: 'CB-C104', type: 11, areaSqm: 72,
      bedrooms: null, bathrooms: 1, floor: '1st', view: 'Plaza', finishing: 'Fully Finished', price: 6_900_000,
      downPayment: 1_035_000, description: 'عيادة طبية مباعة.', status: UnitStatus.Sold,
      visibilityMode: VisibilityMode.SummaryOnly, earlyAccessEndsAtUtc: null, rowVersion: 'uv8', coverImageUrl: null,
    },
  ];

  const histories: Record<string, UnitHistory> = {
    'u-1': { prices: [{ oldPrice: 7_500_000, newPrice: 7_900_000, source: 2, changedAtUtc: ago(6) }], statuses: [] },
    'u-4': { prices: [], statuses: [{ oldStatus: UnitStatus.Available, newStatus: UnitStatus.Reserved, source: 1, changedAtUtc: ago(3) }] },
    'u-8': { prices: [], statuses: [{ oldStatus: UnitStatus.Reserved, newStatus: UnitStatus.Sold, source: 1, changedAtUtc: ago(28) }] },
  };

  const companies: CompanyDetail[] = [
    {
      id: 'c-palm-crest', name: 'Palm Crest Developments', legalName: 'Palm Crest Real Estate Development S.A.E.',
      companyType: CompanyType.Developer, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-104820',
      taxCardNo: 'TX-401-220-889', goeicRegistryNo: null, officialEmail: 'sales@palmcrest.demo.eg',
      phoneNumber: '+201001112233', address: 'Fifth Settlement, New Cairo', contactPersonName: 'Karim El-Masry',
      isPlatformVip: false, uploadedDocumentsCount: 2, createdAtUtc: ago(120), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Developer), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-nile-horizon', name: 'Nile Horizon Properties', legalName: 'Nile Horizon Real Estate Brokerage LLC',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-229110',
      taxCardNo: 'TX-502-881-310', goeicRegistryNo: 'GOEIC-2026-4410', officialEmail: 'brokers@nilehorizon.demo.eg',
      phoneNumber: '+201112223344', address: 'Sheikh Zayed, Giza', contactPersonName: 'Salma Mansour',
      isPlatformVip: true, uploadedDocumentsCount: 3, createdAtUtc: ago(96), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-cairo-key', name: 'Cairo Key Realty', legalName: 'Cairo Key Marketing LLC',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Approved, commercialRegisterNo: 'CR-EG-338142',
      taxCardNo: 'TX-509-112-644', goeicRegistryNo: 'GOEIC-2026-7182', officialEmail: 'info@cairokey.demo.eg',
      phoneNumber: '+201223334455', address: 'Maadi, Cairo', contactPersonName: 'Omar Fawzy',
      isPlatformVip: false, uploadedDocumentsCount: 3, createdAtUtc: ago(72), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage), documents: [], missingRequiredDocumentCodes: [],
    },
    {
      id: 'c-red-sea', name: 'Red Sea Prime Brokers', legalName: 'Red Sea Prime Marketing S.A.E.',
      companyType: CompanyType.Brokerage, status: CompanyStatus.Pending, commercialRegisterNo: 'CR-EG-449001',
      taxCardNo: 'TX-615-300-198', goeicRegistryNo: 'GOEIC-2026-9901', officialEmail: 'onboarding@redseaprime.demo.eg',
      phoneNumber: '+201554443322', address: 'New Administrative Capital', contactPersonName: 'Nadia Hassan',
      isPlatformVip: false, uploadedDocumentsCount: 3, createdAtUtc: ago(4), rejectionReason: null, suspensionReason: null,
      requirements: requirements.filter((r) => r.companyType === CompanyType.Brokerage),
      documents: [
        { id: 'doc-1', documentCode: 'COMMERCIAL_REGISTER', originalFileName: 'cr-redsea.pdf', contentType: 'application/pdf', fileSizeBytes: 245_000, verificationStatus: 1, uploadedAtUtc: ago(4), signedDownloadUrl: null },
        { id: 'doc-2', documentCode: GOEIC_DOCUMENT, originalFileName: 'goeic-cert-2026.pdf', contentType: 'application/pdf', fileSizeBytes: 312_000, verificationStatus: 1, uploadedAtUtc: ago(4), signedDownloadUrl: null },
      ],
      missingRequiredDocumentCodes: [],
    },
  ];

  const allKeys = DEMO_PERMISSIONS.map((p) => p.key);
  const roles: Role[] = [
    { id: 'r-owner', name: 'Company Owner', isOwnerRole: true, description: 'Full company sovereignty.', isSystemDefault: true, activeMembersCount: 1, permissions: allKeys },
    { id: 'r-sales-dir', name: 'Sales Director', isOwnerRole: false, description: 'Projects, units, pricing, offers & VIP visibility.', isSystemDefault: true, activeMembersCount: 1, permissions: ['projects.view', 'projects.edit', 'projects.publish', 'units.view', 'units.edit', 'units.price.edit', 'units.status.edit', 'units.offers.manage', 'units.import_ai', 'visibility.manage_mode', 'visibility.early_access.toggle', 'posts.view', 'posts.create', 'posts.publish', 'posts.whatsapp_broadcast', 'team.view'] },
    { id: 'r-marketing', name: 'Marketing Manager', isOwnerRole: false, description: 'Company profile, posts, WhatsApp broadcasts & media.', isSystemDefault: true, activeMembersCount: 1, permissions: ['company.profile.view', 'company.profile.edit', 'posts.view', 'posts.create', 'posts.edit', 'posts.publish', 'posts.whatsapp_broadcast', 'projects.view'] },
  ];

  const members: MemberDetail[] = [
    {
      membershipId: 'm-1', userId: 'u-dev-owner', email: 'developer@demo.yallabroker.eg', fullName: 'Karim El-Masry',
      phoneNumber: '+201001112233', jobTitle: 'Founder & CEO', teamId: 'g-1', teamName: 'New Cairo Sales',
      dataScope: DataScope.Company, isCompanyOwner: true, status: MembershipStatus.Active, joinedAtUtc: ago(120),
      roles: [{ id: 'r-owner', name: 'Company Owner', isOwnerRole: true }], permissionOverrides: [], effectivePermissions: allKeys,
    },
    {
      membershipId: 'm-2', userId: 'u-sales-dir', email: 'tarek.nabil@palmcrest.demo.eg', fullName: 'Tarek Nabil',
      phoneNumber: '+201094455661', jobTitle: 'Sales Director', teamId: 'g-1', teamName: 'New Cairo Sales',
      dataScope: DataScope.Company, isCompanyOwner: false, status: MembershipStatus.Active, joinedAtUtc: ago(80),
      roles: [{ id: 'r-sales-dir', name: 'Sales Director', isOwnerRole: false }], permissionOverrides: [], effectivePermissions: roles[1]?.permissions ?? [],
    },
    {
      membershipId: 'm-3', userId: 'u-mkt', email: 'hana.sherif@palmcrest.demo.eg', fullName: 'Hana Sherif',
      phoneNumber: '+201028877112', jobTitle: 'Marketing Lead', teamId: null, teamName: null,
      dataScope: DataScope.Own, isCompanyOwner: false, status: MembershipStatus.Active, joinedAtUtc: ago(48),
      roles: [{ id: 'r-marketing', name: 'Marketing Manager', isOwnerRole: false }], permissionOverrides: [], effectivePermissions: roles[2]?.permissions ?? [],
    },
  ];

  return {
    persona: 'developer',
    profile: {
      companyName: 'Palm Crest Developments',
      about: 'شركة تطوير عقاري رائدة تبني مجتمعات سكنية وساحلية وإدارية متكاملة في التجمع الخامس والشيخ زايد ورأس الحكمة.',
      website: 'https://palmcrest.demo.eg',
      phone: '+201001112233',
      email: 'sales@palmcrest.demo.eg',
    },
    projects,
    units,
    histories,
    partners: [{ brokerageId: 'c-nile-horizon', name: 'Nile Horizon Properties', isPlatformVip: true, addedAtUtc: ago(48) }],
    grants: [{ id: 'gr-1', targetKind: VisibilityTargetKind.Unit, targetId: 'u-2', brokerageId: 'c-cairo-key', brokerageName: 'Cairo Key Realty', isPlatformVip: false, grantedAtUtc: ago(12) }],
    posts: [
      {
        id: 'post-1', title: 'إطلاق المرحلة الثانية — Palm Crest East',
        body: 'تم فتح باب الحجز للوحدات الجديدة المطلة على اللاجون بمقدم 10% وتقسيط حتى 8 سنوات. الأسعار محدّثة لحظياً على المنصة.',
        type: PostType.NewProject, status: PostStatus.Published, visibilityMode: VisibilityMode.Public, earlyAccessEndsAtUtc: null,
        projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: null, unitCode: null,
        scheduledForUtc: null, publishedAtUtc: ago(10), createdAtUtc: ago(12), rowVersion: 'pv1',
      },
      {
        id: 'post-2', title: 'إطلاق مبكر VIP لمدة 48 ساعة — Penthouse PC-PH04',
        body: 'فرصة حصرية لشركات VIP المعتمدة على المنصة قبل فتح الوحدة للسوق العام.',
        type: PostType.SpecialOffer, status: PostStatus.Published, visibilityMode: VisibilityMode.PlatformVipEarlyAccess, earlyAccessEndsAtUtc: ahead(36),
        projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: 'u-3', unitCode: 'PC-PH04',
        scheduledForUtc: null, publishedAtUtc: ago(2), createdAtUtc: ago(2), rowVersion: 'pv2',
      },
    ],
    offers: [
      {
        id: 'off-1', projectId: 'p-palm-crest', projectName: 'Palm Crest East', unitId: 'u-1', unitCode: 'PC-A101',
        title: 'خصم الإطلاق 5% للحجز الفوري', description: 'يسري الخصم على التعاقدات الجديدة خلال هذا الشهر.',
        discountPercent: 5, discountAmount: null, offerPrice: 7_505_000, startsAtUtc: ago(24), endsAtUtc: ahead(240), isActive: true, createdAtUtc: ago(24),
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
        signedUrl: '#demo-brochure', createdAtUtc: ago(20),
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
      { id: 'inv-1', email: 'youssef.ali@palmcrest.demo.eg', fullName: 'Youssef Ali', jobTitle: 'Senior Sales', roleName: 'Sales Director', status: InvitationStatus.Pending, expiresAtUtc: ahead(120) },
    ],
    groups: [
      { id: 'g-1', name: 'New Cairo Sales', description: 'East Cairo launches & brokerage coordination', leaderMembershipId: 'm-2', membersCount: 2 },
    ],
  };
}

export interface PhaseProgressItem {
  phase: number;
  titleAr: string;
  titleEn: string;
  status: 'done' | 'next' | 'planned';
  percent: number;
  highlightsAr: string;
  highlightsEn: string;
}

export const PROJECT_PROGRESS: PhaseProgressItem[] = [
  { phase: 0, titleAr: 'تدقيق البيئة واكتشاف التقنيات', titleEn: 'Project Audit & Tech Stack', status: 'done', percent: 100, highlightsAr: '.NET 10 LTS + SQL Server 2022 + React/Expo Monorepo', highlightsEn: '.NET 10 LTS + SQL Server 2022 + React/Expo Monorepo' },
  { phase: 1, titleAr: 'دراسة السوق والجدوى والتسعير', titleEn: 'Market Study & Pricing Model', status: 'done', percent: 100, highlightsAr: '0% عمولة + باقات بالجنيه المصري + عرض إطلاق 25%', highlightsEn: '0% commission cut + EGP plans + 25% launch offer' },
  { phase: 2, titleAr: 'هندسة المتطلبات والصلاحيات', titleEn: 'PRD, 95+ Permissions & RTM', status: 'done', percent: 100, highlightsAr: 'وثائق المتطلبات ومصفوفة الصلاحيات الكاملة', highlightsEn: 'Full PRD, business rules, and permissions matrix' },
  { phase: 3, titleAr: 'المعمارية وقاعدة البيانات وعقود AI', titleEn: 'Architecture, SQL ERD & AI Contracts', status: 'done', percent: 100, highlightsAr: 'Modular Monolith + SQL Server RLS + Webhooks DOC-10', highlightsEn: 'Modular Monolith + SQL Server RLS + AI Webhooks' },
  { phase: 4, titleAr: 'نظام التصميم (Web + Mobile)', titleEn: 'Design System (Web + Mobile)', status: 'done', percent: 100, highlightsAr: 'هوية زمردية زجاجية + Base UI + GSAP + RTL/LTR', highlightsEn: 'Emerald glass UI + Base UI + GSAP + RTL/LTR' },
  { phase: 5, titleAr: 'البنية التحتية + Docker Stack', titleEn: 'Foundation & Docker Stack', status: 'done', percent: 100, highlightsAr: 'SQL Server 2022 + Redis 7 + RustFS S3 + Hangfire + RLS', highlightsEn: 'SQL Server 2022 + Redis 7 + RustFS S3 + Hangfire + RLS' },
  { phase: 6, titleAr: 'الهوية وتسجيل الشركات وGOEIC', titleEn: 'Auth, MFA, KYC & GOEIC', status: 'done', percent: 100, highlightsAr: 'Dual Auth + MFA + فحص Magic Bytes + طابور التوثيق', highlightsEn: 'Dual Auth + MFA + Magic Bytes + KYC verification' },
  { phase: 7, titleAr: 'إدارة الفرق وباني الصلاحيات', titleEn: 'Teams & Permission Builder', status: 'done', percent: 100, highlightsAr: 'أدوار مخصصة + استثناءات + منع التصعيد + طرد فوري', highlightsEn: 'Custom roles + overrides + anti-escalation + instant revoke' },
  { phase: 8, titleAr: 'مساحة عمل المطور بالكامل', titleEn: 'Full Developer Workspace', status: 'done', percent: 100, highlightsAr: 'المشاريع، الوحدات، استيراد Excel الذكي، Dual VIP RLS، واتساب، الصور، المنشورات، العروض، التعديل الجماعي', highlightsEn: 'Projects, Units, AI Excel Import, Dual VIP RLS, WhatsApp, Media, Posts, Offers, Bulk Update' },
  { phase: 9, titleAr: 'السوق العقاري والمجتمعات والبحث', titleEn: 'Global Marketplace & Communities', status: 'done', percent: 100, highlightsAr: 'دليل المطورين، البحث المتقدم، المجتمعات، عزل Dual VIP RLS، وحملات Launch Boost', highlightsEn: 'Directories, advanced search, communities, Dual VIP RLS, Launch Boost slots' },
  { phase: 10, titleAr: 'المتابعة والإشعارات الفورية (SignalR)', titleEn: 'Following & Real-Time Notifications', status: 'done', percent: 100, highlightsAr: 'SignalR + Redis Backplane + Push Notifications + أولوية Dual VIP + قفل Anti-Spam اليومي', highlightsEn: 'SignalR + Redis Backplane + Push Notifications + Dual VIP routing + atomic Anti-Spam limit' },
  { phase: 11, titleAr: 'لوحة شركات التسويق والـBroker', titleEn: 'Brokerage & Broker Dashboard', status: 'done', percent: 100, highlightsAr: 'مكتب شركة التسويق، المساحة الشخصية للوسيط، ملف الشركة، وإشراف الفريق بـDataScope (Own/Team/Company) وRLS', highlightsEn: 'Brokerage home, personal broker workspace, company profile, DataScope (Own/Team/Company) supervision & RLS' },
  { phase: 12, titleAr: 'شات الـAI المعزول وHuman Takeover', titleEn: 'Tenant AI Chat & Human Takeover', status: 'done', percent: 100, highlightsAr: 'شات 3 أعمدة، مرفقات وصوت، Webhooks موقعة بـHMAC + Idempotency + DLQ، بوابة مخزون حي بـDual VIP، واستلام بشري فوري (ويب وموبايل) وSQL RLS', highlightsEn: '3-pane live chat, voice/files, HMAC-SHA256 webhooks + DLQ, Dual-VIP Live Inventory Gateway, Human Takeover (Web + Mobile) & SQL RLS' },
  { phase: 13, titleAr: 'إدارة العملاء (CIL) والصفقات وخط الأعمال', titleEn: 'Leads (CIL), Deals & Business Pipeline', status: 'done', percent: 100, highlightsAr: 'إيصال توقيت CIL الموثق، قفل البيانات بعد قرار المطور، 11 مرحلة للصفقة مع قفل ذري للوحدات، ملاحظات سرية محمية بـSQL Server RLS، وخط أعمال البروكر (ويب وموبايل)', highlightsEn: 'Certified CIL timestamp receipts, broker core-lock, 11-stage deal lifecycle with atomic unit lock, SQL RLS internal note secrecy, and My Business Pipeline (Web + Mobile)' },
  { phase: 14, titleAr: 'نظام إدارة العمولات (بسيادة المطور 0%)', titleEn: 'Commission Management Engine (0% Cut)', status: 'done', percent: 100, highlightsAr: 'خطط وقواعد متعددة الأبعاد + عروض عمولة مؤقتة + دقة مالية DECIMAL(18,2) + دفعات جزئية وكاملة + عزل SQL Server RLS + كشف قراءة فقط لشركة التسويق (ويب وموبايل)', highlightsEn: 'Multi-scope plans & temporary bonus rules, exact DECIMAL(18,2) partial/full payouts, SQL Server RLS developer sovereignty (0% cut), and read-only brokerage statements (Web + Mobile)' },
  { phase: 15, titleAr: 'مركز المعرفة ومصادر AI والتقارير', titleEn: 'Knowledge Center (AI Sources) & Reports', status: 'done', percent: 100, highlightsAr: 'مركز معرفة بإصدارات وفحص Magic Bytes + بوابة قراءة AI معزولة بـHMAC وDual VIP + تقارير حية 100% + فعالية روابط واتساب + تصدير CSV آمن ومسجل في AuditLogs (ويب وموبايل) وSQL RLS', highlightsEn: 'Versioned Knowledge Center with Magic-Byte verification, Zero-Trust HMAC Dual-VIP AI Knowledge Gateway, 100% live Enterprise Reports, WhatsApp link effectiveness, audited CSV export (Web + Mobile) & SQL RLS' },
  { phase: 16, titleAr: 'لوحة إدارة المنصة وLaunch Boost', titleEn: 'Platform Admin & Launch Boost', status: 'done', percent: 100, highlightsAr: 'مركز قيادة الإدارة الكامل، تحليلات حية، حملات Launch Boost + CSV + Anti-Spam، مراقبة المحتوى والإعلانات، أدوار الإدارة المخصصة، إعادة الـWebhooks DLQ، سجل التدقيق المحمي (ويب وموبايل Lite) وحماية الحياد التجاري BR-06', highlightsEn: 'Full Platform Admin Control Center, live analytics, Launch Boost campaigns + CSV + Anti-Spam, moderation & announcements, custom admin roles, Webhooks DLQ replay, immutable audit logs (Web + Mobile Admin Lite) & BR-06 neutrality guard' },
  { phase: 17, titleAr: 'الاختبارات الشاملة والتأمين والأداء', titleEn: 'Hardening, Load & Security QA', status: 'next', percent: 0, highlightsAr: 'k6 Load Testing + OWASP + E2E Regression', highlightsEn: 'k6 load tests + OWASP security audit + full regression' },
  { phase: 18, titleAr: 'الإطلاق الإنتاجي والباقات التجارية', titleEn: 'Production Launch & Monetization', status: 'planned', percent: 0, highlightsAr: 'النشر السحابي + تفعيل الفوترة والاشتراكات', highlightsEn: 'Cloud launch + billing & subscription activation' },
];
