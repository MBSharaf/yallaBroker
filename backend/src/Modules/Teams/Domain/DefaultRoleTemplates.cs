using Platform.Shared.Abstractions;
using Platform.Shared.Security;
using P = Platform.Shared.Security.PlatformPermissions;

namespace Platform.Modules.Teams.Domain;

public sealed record DefaultRoleTemplate(
    string Name,
    string Description,
    bool IsOwnerRole,
    DataScope DefaultDataScope,
    IReadOnlyList<string> Permissions);

/// <summary>
/// Customizable starter roles matching DOC-05 (9 Developer + 7 Brokerage + 6 Platform Admin = 22 roles).
/// Companies can edit, extend, or create unlimited custom roles via Permission Builder.
/// </summary>
public static class DefaultRoleTemplates
{
    private static readonly IReadOnlyList<string> AllDeveloperPermissions =
        P.GetForCompanyType(CompanyType.Developer).Select(x => x.Key).ToList();

    private static readonly IReadOnlyList<string> AllBrokeragePermissions =
        P.GetForCompanyType(CompanyType.Brokerage).Select(x => x.Key).ToList();

    private static readonly IReadOnlyList<string> AllPlatformAdminPermissions =
        P.GetForCompanyType(CompanyType.Platform).Select(x => x.Key).ToList();

    public static readonly IReadOnlyList<DefaultRoleTemplate> DeveloperRoles =
    [
        new("Company Owner", "Full administrative and commercial control over the Developer company.", true, DataScope.Company, AllDeveloperPermissions),
        new("Company Admin", "Company administrator with full operational permissions (cannot remove Company Owner).", false, DataScope.Company, AllDeveloperPermissions),
        new("Sales Director", "Leads projects, units, pricing, visibility, leads, deals, and live chat.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Team.View, P.Team.ActivityView,
            P.Projects.View, P.Projects.Create, P.Projects.Edit, P.Projects.Delete, P.Projects.Publish,
            P.Units.View, P.Units.Create, P.Units.Edit, P.Units.Delete, P.Units.PriceEdit, P.Units.PriceApprove, P.Units.StatusEdit, P.Units.OffersManage, P.Units.ImportAi, P.Units.Export,
            P.Visibility.ManageMode, P.Visibility.VipPartnersManage, P.Visibility.EarlyAccessToggle,
            P.Posts.View, P.Posts.Create, P.Posts.Edit, P.Posts.Delete, P.Posts.Publish, P.Posts.WhatsappBroadcast,
            P.Leads.View, P.Leads.Create, P.Leads.Edit, P.Leads.Delete, P.Leads.Approve, P.Leads.Reject, P.Leads.RequestUpdate, P.Leads.Assign, P.Leads.InternalNotesManage, P.Leads.RulesManage,
            P.Deals.View, P.Deals.Create, P.Deals.Edit, P.Deals.Delete, P.Deals.StatusManage, P.Deals.DocumentsManage,
            P.Commissions.View,
            P.Chat.View, P.Chat.Takeover, P.Chat.Reply, P.Chat.Handback, P.Chat.Close, P.Chat.AgentSettingsManage,
            P.Knowledge.View, P.Knowledge.Create, P.Knowledge.Edit, P.Knowledge.Delete, P.Knowledge.AiSourcesManage,
            P.Reports.View, P.Reports.Export
        ]),
        new("Sales Manager", "Manages team leads, deals, unit edits, and live chat handovers.", false, DataScope.Team,
        [
            P.Company.ProfileView, P.Team.View, P.Team.ActivityView,
            P.Projects.View,
            P.Units.View, P.Units.Edit, P.Units.StatusEdit, P.Units.ImportAi,
            P.Visibility.EarlyAccessToggle,
            P.Posts.View, P.Posts.WhatsappBroadcast,
            P.Leads.View, P.Leads.Create, P.Leads.Edit, P.Leads.Approve, P.Leads.Reject, P.Leads.RequestUpdate, P.Leads.Assign, P.Leads.InternalNotesManage,
            P.Deals.View, P.Deals.Create, P.Deals.Edit, P.Deals.StatusManage, P.Deals.DocumentsManage,
            P.Commissions.View,
            P.Chat.View, P.Chat.Takeover, P.Chat.Reply, P.Chat.Handback,
            P.Knowledge.View,
            P.Reports.View
        ]),
        new("Sales Agent", "Handles assigned leads, deals, and broker conversations.", false, DataScope.Own,
        [
            P.Company.ProfileView, P.Projects.View, P.Units.View, P.Posts.View,
            P.Leads.View, P.Leads.Create, P.Leads.Edit, P.Leads.RequestUpdate,
            P.Deals.View, P.Deals.Create, P.Deals.Edit,
            P.Chat.View, P.Chat.Takeover, P.Chat.Reply, P.Chat.Handback,
            P.Knowledge.View
        ]),
        new("Marketing Manager", "Manages company profile, posts, broadcasts, knowledge center, and marketing analytics.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Company.ProfileEdit,
            P.Projects.View, P.Projects.Edit,
            P.Units.View,
            P.Visibility.EarlyAccessToggle,
            P.Posts.View, P.Posts.Create, P.Posts.Edit, P.Posts.Delete, P.Posts.Publish, P.Posts.WhatsappBroadcast,
            P.Leads.View, P.Chat.View,
            P.Knowledge.View, P.Knowledge.Create, P.Knowledge.Edit, P.Knowledge.Delete, P.Knowledge.AiSourcesManage,
            P.Reports.View
        ]),
        new("Content Manager", "Creates and updates marketing posts, media, and brochures.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Company.ProfileEdit,
            P.Projects.View, P.Projects.Edit, P.Units.View,
            P.Posts.View, P.Posts.Create, P.Posts.Edit, P.Posts.Delete, P.Posts.Publish, P.Posts.WhatsappBroadcast,
            P.Knowledge.View, P.Knowledge.Create, P.Knowledge.Edit, P.Knowledge.Delete
        ]),
        new("Customer Support Agent", "Monitors live AI chats, performs human takeover, and supports broker inquiries.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Projects.View, P.Units.View, P.Posts.View,
            P.Leads.View, P.Leads.RequestUpdate, P.Deals.View,
            P.Chat.View, P.Chat.Takeover, P.Chat.Reply, P.Chat.Handback, P.Chat.Close,
            P.Knowledge.View, P.Reports.View
        ]),
        new("Finance / Commission Manager", "Manages commission plans, rules, approvals, payout records, and financial exports.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Projects.View, P.Units.View, P.Leads.View, P.Deals.View,
            P.Commissions.View, P.Commissions.PlansManage, P.Commissions.RecordsCreate, P.Commissions.Approve, P.Commissions.PaymentsManage, P.Commissions.Export,
            P.Reports.View, P.Reports.Export, P.Audit.CompanyView
        ])
    ];

    public static readonly IReadOnlyList<DefaultRoleTemplate> BrokerageRoles =
    [
        new("Company Owner", "Full administrative and commercial control over the Brokerage company.", true, DataScope.Company, AllBrokeragePermissions),
        new("Company Admin", "Brokerage administrator with full operational permissions (cannot remove Company Owner).", false, DataScope.Company, AllBrokeragePermissions),
        new("Sales Manager", "Oversees all brokerage leads, deals, chats, team activity, and reports.", false, DataScope.Company,
        [
            P.Company.ProfileView, P.Team.View, P.Team.ActivityView,
            P.Marketplace.View, P.Marketplace.FollowManage, P.Marketplace.SavedManage, P.Marketplace.ShareCard,
            P.BrokerChat.View, P.BrokerChat.Send,
            P.Pipeline.LeadsView, P.Pipeline.LeadsCreate, P.Pipeline.LeadsEditAllowed, P.Pipeline.LeadsNotesAdd, P.Pipeline.ClientsMove, P.Pipeline.DealsView, P.Pipeline.CommissionsView,
            P.Reports.View, P.Reports.Export
        ]),
        new("Team Leader", "Leads a brokerage sales team with Team-scoped visibility and activity tracking.", false, DataScope.Team,
        [
            P.Company.ProfileView, P.Team.View, P.Team.ActivityView,
            P.Marketplace.View, P.Marketplace.FollowManage, P.Marketplace.SavedManage, P.Marketplace.ShareCard,
            P.BrokerChat.View, P.BrokerChat.Send,
            P.Pipeline.LeadsView, P.Pipeline.LeadsCreate, P.Pipeline.LeadsEditAllowed, P.Pipeline.LeadsNotesAdd, P.Pipeline.ClientsMove, P.Pipeline.DealsView, P.Pipeline.CommissionsView,
            P.Reports.View
        ]),
        new("Senior Broker", "Explores marketplace, chats with developers/AI, registers CIL leads, and tracks personal deals.", false, DataScope.Own,
        [
            P.Company.ProfileView,
            P.Marketplace.View, P.Marketplace.FollowManage, P.Marketplace.SavedManage, P.Marketplace.ShareCard,
            P.BrokerChat.View, P.BrokerChat.Send,
            P.Pipeline.LeadsView, P.Pipeline.LeadsCreate, P.Pipeline.LeadsEditAllowed, P.Pipeline.LeadsNotesAdd, P.Pipeline.DealsView, P.Pipeline.CommissionsView
        ]),
        new("Broker", "Explores marketplace, chats with developers/AI, registers leads, and views own deals and commissions.", false, DataScope.Own,
        [
            P.Company.ProfileView,
            P.Marketplace.View, P.Marketplace.FollowManage, P.Marketplace.SavedManage, P.Marketplace.ShareCard,
            P.BrokerChat.View, P.BrokerChat.Send,
            P.Pipeline.LeadsView, P.Pipeline.LeadsCreate, P.Pipeline.LeadsEditAllowed, P.Pipeline.LeadsNotesAdd, P.Pipeline.DealsView, P.Pipeline.CommissionsView
        ]),
        new("Sales Agent", "Explores marketplace, chats with developers/AI, registers and follows up own leads and deals.", false, DataScope.Own,
        [
            P.Company.ProfileView,
            P.Marketplace.View, P.Marketplace.FollowManage, P.Marketplace.SavedManage, P.Marketplace.ShareCard,
            P.BrokerChat.View, P.BrokerChat.Send,
            P.Pipeline.LeadsView, P.Pipeline.LeadsCreate, P.Pipeline.LeadsEditAllowed, P.Pipeline.LeadsNotesAdd, P.Pipeline.DealsView
        ])
    ];

    public static readonly IReadOnlyList<DefaultRoleTemplate> PlatformAdminRoles =
    [
        new("Super Admin", "Full platform governance access (strictly excludes company commercial decisions per BR-06).", true, DataScope.Company, AllPlatformAdminPermissions),
        new("Platform Admin", "Manages companies, communities, moderation, campaigns, and platform settings.", false, DataScope.Company,
            AllPlatformAdminPermissions.Where(p => p != P.PlatformAdmin.RolesManage).ToList()),
        new("Company Verification Admin", "Reviews company documents (Commercial Register, Tax Card, GOEIC) and approves/rejects applications.", false, DataScope.Company,
        [
            P.PlatformAdmin.CompaniesView, P.PlatformAdmin.CompaniesVerify, P.PlatformAdmin.CompaniesApprove,
            P.PlatformAdmin.CompaniesReject, P.PlatformAdmin.CompaniesSuspend, P.PlatformAdmin.AnalyticsView, P.PlatformAdmin.AuditView
        ]),
        new("Community Manager", "Creates and manages real estate communities and pinned posts.", false, DataScope.Company,
        [
            P.PlatformAdmin.CompaniesView, P.PlatformAdmin.CommunitiesView, P.PlatformAdmin.CommunitiesCreate,
            P.PlatformAdmin.CommunitiesEdit, P.PlatformAdmin.CommunitiesDelete, P.PlatformAdmin.CommunitiesPin,
            P.PlatformAdmin.PostsView, P.PlatformAdmin.CampaignsView, P.PlatformAdmin.AnalyticsView
        ]),
        new("Content Moderator", "Reviews and moderates violating posts and manages platform announcements.", false, DataScope.Company,
        [
            P.PlatformAdmin.CompaniesView, P.PlatformAdmin.CommunitiesView, P.PlatformAdmin.CommunitiesPin,
            P.PlatformAdmin.PostsView, P.PlatformAdmin.PostsModerateDelete, P.PlatformAdmin.AnnouncementsManage, P.PlatformAdmin.ProjectsHide
        ]),
        new("Support Admin", "Monitors system health, background jobs, logs, and replays failed webhooks.", false, DataScope.Company,
        [
            P.PlatformAdmin.CompaniesView, P.PlatformAdmin.CommunitiesView, P.PlatformAdmin.PostsView,
            P.PlatformAdmin.CampaignsView, P.PlatformAdmin.AnalyticsView, P.PlatformAdmin.WebhooksDlqManage,
            P.PlatformAdmin.JobsView, P.PlatformAdmin.LogsView, P.PlatformAdmin.AuditView, P.PlatformAdmin.SupportManage
        ])
    ];

    public static IReadOnlyList<DefaultRoleTemplate> GetForCompanyType(CompanyType companyType) => companyType switch
    {
        CompanyType.Developer => DeveloperRoles,
        CompanyType.Brokerage => BrokerageRoles,
        CompanyType.Platform => PlatformAdminRoles,
        _ => []
    };
}
