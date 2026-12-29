using Platform.Shared.Abstractions;

namespace Platform.Shared.Security;

public enum DataScope : byte
{
    Own = 1,
    Team = 2,
    Company = 3
}

public enum PermissionScope : byte
{
    Platform = 0,
    CompanyCommon = 1,
    Developer = 2,
    Brokerage = 3
}

public sealed record PermissionCatalogItem(
    string Key,
    string Module,
    string Action,
    PermissionScope Scope,
    bool SupportsDataScope,
    string DisplayNameEn,
    string DisplayNameAr);

/// <summary>
/// Master Permission Keys Catalog matching DOC-05 (05-permissions-matrix.md) 100%.
/// All authorization decisions are evaluated exclusively in the Backend.
/// </summary>
public static class PlatformPermissions
{
    public static class Company
    {
        public const string ProfileView = "company.profile.view";
        public const string ProfileEdit = "company.profile.edit";
    }

    public static class Billing
    {
        public const string Manage = "billing.manage";
    }

    public static class Team
    {
        public const string View = "team.view";
        public const string Invite = "team.invite";
        public const string Edit = "team.edit";
        public const string Deactivate = "team.deactivate";
        public const string Delete = "team.delete";
        public const string ActivityView = "team.activity.view";
    }

    public static class Roles
    {
        public const string View = "roles.view";
        public const string Create = "roles.create";
        public const string Edit = "roles.edit";
        public const string Delete = "roles.delete";
        public const string AssignPermissions = "roles.assign_permissions";
    }

    public static class Reports
    {
        public const string View = "reports.view";
        public const string Export = "reports.export";
    }

    public static class Audit
    {
        public const string CompanyView = "audit.company.view";
    }

    // Developer-only permissions
    public static class Projects
    {
        public const string View = "projects.view";
        public const string Create = "projects.create";
        public const string Edit = "projects.edit";
        public const string Delete = "projects.delete";
        public const string Publish = "projects.publish";
    }

    public static class Units
    {
        public const string View = "units.view";
        public const string Create = "units.create";
        public const string Edit = "units.edit";
        public const string Delete = "units.delete";
        public const string PriceEdit = "units.price.edit";
        public const string PriceApprove = "units.price.approve";
        public const string StatusEdit = "units.status.edit";
        public const string OffersManage = "units.offers.manage";
        public const string ImportAi = "units.import_ai";
        public const string Export = "units.export";
    }

    public static class Visibility
    {
        public const string ManageMode = "visibility.manage_mode";
        public const string VipPartnersManage = "visibility.vip_partners.manage";
        public const string EarlyAccessToggle = "visibility.early_access.toggle";
    }

    public static class Posts
    {
        public const string View = "posts.view";
        public const string Create = "posts.create";
        public const string Edit = "posts.edit";
        public const string Delete = "posts.delete";
        public const string Publish = "posts.publish";
        public const string WhatsappBroadcast = "posts.whatsapp_broadcast";
    }

    public static class Leads
    {
        public const string View = "leads.view";
        public const string Create = "leads.create";
        public const string Edit = "leads.edit";
        public const string Delete = "leads.delete";
        public const string Approve = "leads.approve";
        public const string Reject = "leads.reject";
        public const string RequestUpdate = "leads.request_update";
        public const string Assign = "leads.assign";
        public const string InternalNotesManage = "leads.internal_notes.manage";
        public const string RulesManage = "leads.rules.manage";
    }

    public static class Deals
    {
        public const string View = "deals.view";
        public const string Create = "deals.create";
        public const string Edit = "deals.edit";
        public const string Delete = "deals.delete";
        public const string StatusManage = "deals.status.manage";
        public const string DocumentsManage = "deals.documents.manage";
    }

    public static class Commissions
    {
        public const string View = "commissions.view";
        public const string PlansManage = "commissions.plans.manage";
        public const string RecordsCreate = "commissions.records.create";
        public const string Approve = "commissions.approve";
        public const string PaymentsManage = "commissions.payments.manage";
        public const string Export = "commissions.export";
    }

    public static class Chat
    {
        public const string View = "chat.view";
        public const string Takeover = "chat.takeover";
        public const string Reply = "chat.reply";
        public const string Handback = "chat.handback";
        public const string Close = "chat.close";
        public const string AgentSettingsManage = "chat.agent_settings.manage";
    }

    public static class Knowledge
    {
        public const string View = "knowledge.view";
        public const string Create = "knowledge.create";
        public const string Edit = "knowledge.edit";
        public const string Delete = "knowledge.delete";
        public const string AiSourcesManage = "knowledge.ai_sources.manage";
    }

    // Brokerage-only permissions
    public static class Marketplace
    {
        public const string View = "marketplace.view";
        public const string FollowManage = "marketplace.follow.manage";
        public const string SavedManage = "marketplace.saved.manage";
        public const string ShareCard = "marketplace.share_card";
    }

    public static class BrokerChat
    {
        public const string View = "broker_chat.view";
        public const string Send = "broker_chat.send";
    }

    public static class Pipeline
    {
        public const string LeadsView = "pipeline.leads.view";
        public const string LeadsCreate = "pipeline.leads.create";
        public const string LeadsEditAllowed = "pipeline.leads.edit_allowed";
        public const string LeadsNotesAdd = "pipeline.leads.notes.add";
        public const string ClientsMove = "pipeline.clients.move";
        public const string DealsView = "pipeline.deals.view";
        public const string CommissionsView = "pipeline.commissions.view";
    }

    // Platform Administration permissions (BR-06: strictly NO commercial company decisions!)
    public static class PlatformAdmin
    {
        public const string CompaniesView = "platform.companies.view";
        public const string CompaniesVerify = "platform.companies.verify";
        public const string CompaniesApprove = "platform.companies.approve";
        public const string CompaniesReject = "platform.companies.reject";
        public const string CompaniesSuspend = "platform.companies.suspend";
        public const string CompaniesVipBadgeManage = "platform.companies.vip_badge.manage";
        public const string VerificationDocsManage = "platform.verification_docs.manage";

        public const string CommunitiesView = "platform.communities.view";
        public const string CommunitiesCreate = "platform.communities.create";
        public const string CommunitiesEdit = "platform.communities.edit";
        public const string CommunitiesDelete = "platform.communities.delete";
        public const string CommunitiesPin = "platform.communities.pin";

        public const string PostsView = "platform.posts.view";
        public const string PostsModerateDelete = "platform.posts.moderate_delete";
        public const string AnnouncementsManage = "platform.announcements.manage";

        public const string CampaignsView = "platform.campaigns.view";
        public const string CampaignsCreate = "platform.campaigns.create";
        public const string CampaignsEdit = "platform.campaigns.edit";
        public const string CampaignsActivateStop = "platform.campaigns.activate_stop";
        public const string CampaignsAnalyticsView = "platform.campaigns.analytics.view";
        public const string CampaignsAntiSpamManage = "platform.campaigns.antispam.manage";

        public const string UsersView = "platform.users.view";
        public const string UsersManage = "platform.users.manage";
        public const string RolesManage = "platform.roles.manage";

        public const string AnalyticsView = "platform.analytics.view";
        public const string SettingsManage = "platform.settings.manage";
        public const string WebhooksDlqManage = "platform.webhooks_dlq.manage";
        public const string JobsView = "platform.jobs.view";
        public const string LogsView = "platform.logs.view";
        public const string AuditView = "platform.audit.view";

        public const string SupportManage = "platform.support.manage";
        public const string BillingView = "platform.billing.view";
        public const string BillingManage = "platform.billing.manage";
        public const string ProjectsHide = "platform.projects.hide";
    }

    public static readonly IReadOnlyList<PermissionCatalogItem> All =
    [
        // Common Company Permissions
        new(Company.ProfileView, "company", "view", PermissionScope.CompanyCommon, false, "View Company Profile", "عرض ملف الشركة"),
        new(Company.ProfileEdit, "company", "edit", PermissionScope.CompanyCommon, false, "Edit Company Profile", "تعديل ملف الشركة"),
        new(Billing.Manage, "billing", "manage", PermissionScope.CompanyCommon, false, "Manage Subscription & Payments", "إدارة الاشتراك والمدفوعات"),
        new(Team.View, "team", "view", PermissionScope.CompanyCommon, true, "View Team Members", "عرض الموظفين"),
        new(Team.Invite, "team", "create", PermissionScope.CompanyCommon, false, "Invite Employees", "دعوة الموظفين"),
        new(Team.Edit, "team", "edit", PermissionScope.CompanyCommon, false, "Edit Employees", "تعديل بيانات الموظفين"),
        new(Team.Deactivate, "team", "manage", PermissionScope.CompanyCommon, false, "Deactivate / Reactivate Employees", "تعطيل وتفعيل الموظفين"),
        new(Team.Delete, "team", "delete", PermissionScope.CompanyCommon, false, "Delete Employees", "حذف الموظفين"),
        new(Team.ActivityView, "team", "view", PermissionScope.CompanyCommon, true, "View Employee Activity", "عرض نشاط الموظفين"),
        new(Roles.View, "roles", "view", PermissionScope.CompanyCommon, false, "View Roles", "عرض الأدوار"),
        new(Roles.Create, "roles", "create", PermissionScope.CompanyCommon, false, "Create Custom Roles", "إنشاء أدوار مخصصة"),
        new(Roles.Edit, "roles", "edit", PermissionScope.CompanyCommon, false, "Edit Roles", "تعديل الأدوار"),
        new(Roles.Delete, "roles", "delete", PermissionScope.CompanyCommon, false, "Delete Roles", "حذف الأدوار"),
        new(Roles.AssignPermissions, "roles", "manage", PermissionScope.CompanyCommon, false, "Assign Permissions & Overrides", "تحديد صلاحيات الموظفين"),
        new(Reports.View, "reports", "view", PermissionScope.CompanyCommon, true, "View Reports", "عرض التقارير"),
        new(Reports.Export, "reports", "export", PermissionScope.CompanyCommon, false, "Export Reports", "تصدير التقارير"),
        new(Audit.CompanyView, "audit", "view", PermissionScope.CompanyCommon, false, "View Company Audit Logs", "عرض سجل الشركة"),

        // Developer Permissions
        new(Projects.View, "projects", "view", PermissionScope.Developer, false, "View Projects", "عرض المشروعات"),
        new(Projects.Create, "projects", "create", PermissionScope.Developer, false, "Create Projects", "إنشاء المشروعات"),
        new(Projects.Edit, "projects", "edit", PermissionScope.Developer, false, "Edit Projects", "تعديل المشروعات"),
        new(Projects.Delete, "projects", "delete", PermissionScope.Developer, false, "Delete Projects", "حذف المشروعات"),
        new(Projects.Publish, "projects", "manage", PermissionScope.Developer, false, "Publish Projects", "نشر المشروعات"),

        new(Units.View, "units", "view", PermissionScope.Developer, false, "View Units", "عرض الوحدات"),
        new(Units.Create, "units", "create", PermissionScope.Developer, false, "Create Units", "إضافة الوحدات"),
        new(Units.Edit, "units", "edit", PermissionScope.Developer, false, "Edit Units", "تعديل الوحدات"),
        new(Units.Delete, "units", "delete", PermissionScope.Developer, false, "Delete Units", "حذف الوحدات"),
        new(Units.PriceEdit, "units", "edit", PermissionScope.Developer, false, "Edit Unit Prices", "تعديل أسعار الوحدات"),
        new(Units.PriceApprove, "units", "approve", PermissionScope.Developer, false, "Approve Big Price Drops", "الموافقة على الخصومات الكبيرة"),
        new(Units.StatusEdit, "units", "edit", PermissionScope.Developer, false, "Change Unit Availability Status", "تغيير حالة توفر الوحدات"),
        new(Units.OffersManage, "units", "manage", PermissionScope.Developer, false, "Manage Special Offers", "إدارة العروض الخاصة"),
        new(Units.ImportAi, "units", "create", PermissionScope.Developer, false, "Smart AI Price Sheet Import", "تحديث الأسعار من Excel"),
        new(Units.Export, "units", "export", PermissionScope.Developer, false, "Export Units", "تصدير الوحدات"),

        new(Visibility.ManageMode, "visibility", "manage", PermissionScope.Developer, false, "Manage Inventory Visibility Modes", "تحديد مين يشوف الوحدات"),
        new(Visibility.VipPartnersManage, "visibility", "manage", PermissionScope.Developer, false, "Manage Private VIP Partners", "إدارة شركاء VIP"),
        new(Visibility.EarlyAccessToggle, "visibility", "manage", PermissionScope.Developer, false, "Toggle Platform VIP Early Access", "عرض الوحدات لشركات VIP الأول"),

        new(Posts.View, "posts", "view", PermissionScope.Developer, false, "View Posts", "عرض المنشورات"),
        new(Posts.Create, "posts", "create", PermissionScope.Developer, false, "Create Posts", "إنشاء المنشورات"),
        new(Posts.Edit, "posts", "edit", PermissionScope.Developer, false, "Edit Posts", "تعديل المنشورات"),
        new(Posts.Delete, "posts", "delete", PermissionScope.Developer, false, "Delete Posts", "حذف المنشورات"),
        new(Posts.Publish, "posts", "manage", PermissionScope.Developer, false, "Publish Posts", "نشر المنشورات"),
        new(Posts.WhatsappBroadcast, "posts", "manage", PermissionScope.Developer, false, "Generate WhatsApp Update Broadcast", "تجهيز رسالة التحديث لواتساب"),

        new(Leads.View, "leads", "view", PermissionScope.Developer, true, "View Leads (CIL)", "عرض العملاء المسجلين"),
        new(Leads.Create, "leads", "create", PermissionScope.Developer, false, "Create Leads", "إضافة عميل"),
        new(Leads.Edit, "leads", "edit", PermissionScope.Developer, false, "Edit Leads", "تعديل بيانات عميل"),
        new(Leads.Delete, "leads", "delete", PermissionScope.Developer, false, "Delete / Archive Leads", "حذف أو أرشفة عميل"),
        new(Leads.Approve, "leads", "approve", PermissionScope.Developer, false, "Approve Leads", "قبول العملاء"),
        new(Leads.Reject, "leads", "reject", PermissionScope.Developer, false, "Reject Leads", "رفض العملاء"),
        new(Leads.RequestUpdate, "leads", "edit", PermissionScope.Developer, false, "Request Lead Update", "طلب تحديث بيانات عميل"),
        new(Leads.Assign, "leads", "manage", PermissionScope.Developer, false, "Assign Lead Employee", "تعيين موظف مسؤول"),
        new(Leads.InternalNotesManage, "leads", "manage", PermissionScope.Developer, false, "Manage Internal Lead Notes", "إدارة الملاحظات الداخلية"),
        new(Leads.RulesManage, "leads", "manage", PermissionScope.Developer, false, "Set Client Protection & Answer Time", "تحديد مدة حماية العميل ومهلة الرد"),

        new(Deals.View, "deals", "view", PermissionScope.Developer, true, "View Deals", "عرض الصفقات"),
        new(Deals.Create, "deals", "create", PermissionScope.Developer, false, "Create Deals", "إنشاء الصفقات"),
        new(Deals.Edit, "deals", "edit", PermissionScope.Developer, false, "Edit Deals", "تعديل الصفقات"),
        new(Deals.Delete, "deals", "delete", PermissionScope.Developer, false, "Delete / Archive Deals", "حذف أو أرشفة الصفقات"),
        new(Deals.StatusManage, "deals", "manage", PermissionScope.Developer, false, "Manage Deal Lifecycle Status", "إدارة مراحل الصفقة"),
        new(Deals.DocumentsManage, "deals", "manage", PermissionScope.Developer, false, "Manage Deal Documents", "إدارة مستندات الصفقات"),

        new(Commissions.View, "commissions", "view", PermissionScope.Developer, false, "View Commissions", "عرض العمولات"),
        new(Commissions.PlansManage, "commissions", "manage", PermissionScope.Developer, false, "Manage Commission Plans & Rules", "إدارة خطط وقواعد العمولات"),
        new(Commissions.RecordsCreate, "commissions", "create", PermissionScope.Developer, false, "Create Commission Records", "إنشاء سجلات العمولات"),
        new(Commissions.Approve, "commissions", "approve", PermissionScope.Developer, false, "Approve Commissions", "اعتماد العمولات"),
        new(Commissions.PaymentsManage, "commissions", "manage", PermissionScope.Developer, false, "Record Commission Payments", "تسجيل دفعات العمولات"),
        new(Commissions.Export, "commissions", "export", PermissionScope.Developer, false, "Export Commissions", "تصدير العمولات"),

        new(Chat.View, "chat", "view", PermissionScope.Developer, true, "View Live Conversations", "عرض المحادثات"),
        new(Chat.Takeover, "chat", "manage", PermissionScope.Developer, false, "Human Takeover from AI", "استلام المحادثة من المساعد الذكي"),
        new(Chat.Reply, "chat", "create", PermissionScope.Developer, false, "Reply in Conversations", "الرد في المحادثات"),
        new(Chat.Handback, "chat", "manage", PermissionScope.Developer, false, "Handback Conversation to AI", "إعادة المحادثة للمساعد الذكي"),
        new(Chat.Close, "chat", "manage", PermissionScope.Developer, false, "Close / Archive Conversations", "إغلاق المحادثات"),
        new(Chat.AgentSettingsManage, "chat", "manage", PermissionScope.Developer, false, "Manage AI Agent Integration Settings", "إعدادات ربط المساعد الذكي"),

        new(Knowledge.View, "knowledge", "view", PermissionScope.Developer, false, "View Knowledge Center", "عرض الملفات والإجابات"),
        new(Knowledge.Create, "knowledge", "create", PermissionScope.Developer, false, "Upload Knowledge Documents", "إضافة الملفات والإجابات"),
        new(Knowledge.Edit, "knowledge", "edit", PermissionScope.Developer, false, "Edit Knowledge Documents", "تعديل الملفات والإجابات"),
        new(Knowledge.Delete, "knowledge", "delete", PermissionScope.Developer, false, "Delete Knowledge Documents", "حذف الملفات والإجابات"),
        new(Knowledge.AiSourcesManage, "knowledge", "manage", PermissionScope.Developer, false, "Manage AI Knowledge Sources", "تحديد الملفات اللي المساعد بيرد منها"),

        // Brokerage Permissions
        new(Marketplace.View, "marketplace", "view", PermissionScope.Brokerage, false, "Explore Marketplace", "تصفح السوق العقاري"),
        new(Marketplace.FollowManage, "marketplace", "manage", PermissionScope.Brokerage, false, "Follow / Unfollow Developers", "متابعة المطورين"),
        new(Marketplace.SavedManage, "marketplace", "manage", PermissionScope.Brokerage, false, "Save Projects & Units", "حفظ المشروعات والوحدات"),
        new(Marketplace.ShareCard, "marketplace", "export", PermissionScope.Brokerage, false, "Share Clean Unit Card", "مشاركة كارت الوحدة للعميل"),
        new(BrokerChat.View, "broker_chat", "view", PermissionScope.Brokerage, true, "View Brokerage Chats", "عرض محادثات المطورين"),
        new(BrokerChat.Send, "broker_chat", "create", PermissionScope.Brokerage, false, "Send Messages to Developers/AI", "مراسلة المطورين والمساعد الذكي"),
        new(Pipeline.LeadsView, "pipeline", "view", PermissionScope.Brokerage, true, "View Pipeline Leads", "عرض العملاء المسجلين عند المطورين"),
        new(Pipeline.LeadsCreate, "pipeline", "create", PermissionScope.Brokerage, false, "Register Lead (CIL)", "تسجيل عميل جديد"),
        new(Pipeline.LeadsEditAllowed, "pipeline", "edit", PermissionScope.Brokerage, false, "Edit Lead When Allowed", "تعديل بيانات العميل في الحالات المسموحة"),
        new(Pipeline.LeadsNotesAdd, "pipeline", "create", PermissionScope.Brokerage, false, "Add Notes to Lead/Deal", "إضافة ملاحظات للعملاء والصفقات"),
        new(Pipeline.ClientsMove, "pipeline", "manage", PermissionScope.Brokerage, true, "Move Clients Between Employees", "نقل العملاء بين الموظفين"),
        new(Pipeline.DealsView, "pipeline", "view", PermissionScope.Brokerage, true, "View Pipeline Deals", "عرض الصفقات"),
        new(Pipeline.CommissionsView, "pipeline", "view", PermissionScope.Brokerage, true, "View Disclosed Commissions", "عرض العمولات المعلنة"),

        // Platform Admin Permissions
        new(PlatformAdmin.CompaniesView, "platform.companies", "view", PermissionScope.Platform, false, "View Companies", "عرض الشركات"),
        new(PlatformAdmin.CompaniesVerify, "platform.companies", "manage", PermissionScope.Platform, false, "Review Verification Docs", "مراجعة مستندات التوثيق"),
        new(PlatformAdmin.CompaniesApprove, "platform.companies", "approve", PermissionScope.Platform, false, "Approve Companies", "قبول الشركات"),
        new(PlatformAdmin.CompaniesReject, "platform.companies", "reject", PermissionScope.Platform, false, "Reject Companies", "رفض الشركات"),
        new(PlatformAdmin.CompaniesSuspend, "platform.companies", "manage", PermissionScope.Platform, false, "Suspend / Reactivate Companies", "إيقاف الشركات وإعادة تفعيلها"),
        new(PlatformAdmin.CompaniesVipBadgeManage, "platform.companies", "manage", PermissionScope.Platform, false, "Manage Platform VIP Badge", "إدارة شارة VIP"),
        new(PlatformAdmin.VerificationDocsManage, "platform.companies", "manage", PermissionScope.Platform, false, "Configure Verification Doc Rules", "إدارة المستندات المطلوبة"),

        new(PlatformAdmin.CommunitiesView, "platform.communities", "view", PermissionScope.Platform, false, "View Communities", "عرض المجتمعات"),
        new(PlatformAdmin.CommunitiesCreate, "platform.communities", "create", PermissionScope.Platform, false, "Create Communities", "إنشاء المجتمعات"),
        new(PlatformAdmin.CommunitiesEdit, "platform.communities", "edit", PermissionScope.Platform, false, "Edit Communities", "تعديل المجتمعات"),
        new(PlatformAdmin.CommunitiesDelete, "platform.communities", "delete", PermissionScope.Platform, false, "Delete / Archive Communities", "حذف أو أرشفة المجتمعات"),
        new(PlatformAdmin.CommunitiesPin, "platform.communities", "manage", PermissionScope.Platform, false, "Pin Community Posts", "تثبيت المنشورات"),

        new(PlatformAdmin.PostsView, "platform.content", "view", PermissionScope.Platform, false, "View Platform Content", "عرض المحتوى"),
        new(PlatformAdmin.PostsModerateDelete, "platform.content", "delete", PermissionScope.Platform, false, "Moderate / Delete Violating Posts", "حذف المنشورات المخالفة"),
        new(PlatformAdmin.AnnouncementsManage, "platform.content", "manage", PermissionScope.Platform, false, "Publish Platform Announcements", "نشر الإعلانات الإدارية"),

        new(PlatformAdmin.CampaignsView, "platform.campaigns", "view", PermissionScope.Platform, false, "View Launch Boost Campaigns", "عرض إعلانات المشروعات"),
        new(PlatformAdmin.CampaignsCreate, "platform.campaigns", "create", PermissionScope.Platform, false, "Create Launch Boost Campaigns", "إنشاء إعلانات المشروعات"),
        new(PlatformAdmin.CampaignsEdit, "platform.campaigns", "edit", PermissionScope.Platform, false, "Edit Launch Boost Campaigns", "تعديل إعلانات المشروعات"),
        new(PlatformAdmin.CampaignsActivateStop, "platform.campaigns", "manage", PermissionScope.Platform, false, "Activate / Pause / Stop Campaigns", "تشغيل الإعلانات وإيقافها"),
        new(PlatformAdmin.CampaignsAnalyticsView, "platform.campaigns", "view", PermissionScope.Platform, false, "View Campaign Analytics", "عرض أرقام الإعلانات"),
        new(PlatformAdmin.CampaignsAntiSpamManage, "platform.campaigns", "manage", PermissionScope.Platform, false, "Manage Anti-Spam Daily Limit", "إدارة حد الإشعارات اليومي"),

        new(PlatformAdmin.UsersView, "platform.users", "view", PermissionScope.Platform, false, "View Platform Admins", "عرض مسؤولي المنصة"),
        new(PlatformAdmin.UsersManage, "platform.users", "manage", PermissionScope.Platform, false, "Manage Platform Admins", "إدارة مسؤولي المنصة"),
        new(PlatformAdmin.RolesManage, "platform.users", "manage", PermissionScope.Platform, false, "Manage Platform Admin Roles", "إدارة أدوار مسؤولي المنصة"),

        new(PlatformAdmin.AnalyticsView, "platform.system", "view", PermissionScope.Platform, false, "View Platform Analytics", "عرض تحليلات المنصة"),
        new(PlatformAdmin.SettingsManage, "platform.system", "manage", PermissionScope.Platform, false, "Manage Platform Settings", "إدارة إعدادات المنصة"),
        new(PlatformAdmin.WebhooksDlqManage, "platform.system", "manage", PermissionScope.Platform, false, "Manage Failed Webhooks & DLQ", "إعادة إرسال الرسايل اللي ماوصلتش"),
        new(PlatformAdmin.JobsView, "platform.system", "view", PermissionScope.Platform, false, "View Background Jobs", "متابعة المهام الخلفية"),
        new(PlatformAdmin.LogsView, "platform.system", "view", PermissionScope.Platform, false, "View System Logs", "عرض سجلات النظام"),
        new(PlatformAdmin.AuditView, "platform.system", "view", PermissionScope.Platform, false, "View Admin Audit Logs", "عرض سجل فريق المنصة"),
        new(PlatformAdmin.SupportManage, "platform.support", "manage", PermissionScope.Platform, false, "Answer Support Tickets", "الرد على تذاكر الدعم"),
        new(PlatformAdmin.BillingView, "platform.billing", "view", PermissionScope.Platform, false, "View Subscriptions & Revenue", "عرض الاشتراكات والدخل"),
        new(PlatformAdmin.BillingManage, "platform.billing", "manage", PermissionScope.Platform, false, "Change Prices, Plans & Discount Codes", "تعديل الأسعار والاشتراكات وأكواد الخصم"),
        new(PlatformAdmin.ProjectsHide, "platform.content", "manage", PermissionScope.Platform, false, "Hide Violating Projects", "إخفاء المشروعات المخالفة")
    ];

    public static readonly IReadOnlyDictionary<string, PermissionCatalogItem> ByKey =
        All.ToDictionary(x => x.Key, StringComparer.OrdinalIgnoreCase);

    public static IReadOnlyList<PermissionCatalogItem> GetForCompanyType(CompanyType companyType) => companyType switch
    {
        CompanyType.Developer => All.Where(p => p.Scope is PermissionScope.CompanyCommon or PermissionScope.Developer).ToList(),
        CompanyType.Brokerage => All.Where(p => p.Scope is PermissionScope.CompanyCommon or PermissionScope.Brokerage).ToList(),
        CompanyType.Platform => All.Where(p => p.Scope == PermissionScope.Platform).ToList(),
        _ => []
    };

    public static bool IsValidForCompanyType(string permissionKey, CompanyType companyType)
    {
        if (!ByKey.TryGetValue(permissionKey, out var item))
        {
            return false;
        }

        return companyType switch
        {
            CompanyType.Developer => item.Scope is PermissionScope.CompanyCommon or PermissionScope.Developer,
            CompanyType.Brokerage => item.Scope is PermissionScope.CompanyCommon or PermissionScope.Brokerage,
            CompanyType.Platform => item.Scope == PermissionScope.Platform,
            _ => false
        };
    }

    public static string PolicyNameFor(string permissionKey) => $"perm:{permissionKey}";
}
