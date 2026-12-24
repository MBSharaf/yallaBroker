using System.Text.Json;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Platform.Modules.Notifications.Domain;
using Platform.Modules.Notifications.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;

namespace Platform.Modules.Notifications.Application;

public sealed record CatalogProjectUpdatedPayload(
    Guid EventId,
    DateTime OccurredAtUtc,
    Guid ProjectId,
    string Change,
    int UnitCount,
    Guid? UnitId = null,
    IReadOnlyList<Guid>? UnitIds = null,
    byte? NewStatus = null,
    bool OnlyBrokersWithClients = false);

public interface ICatalogNotificationFanOutService
{
    Task ProcessCatalogUpdateAsync(CatalogProjectUpdatedPayload payload, CancellationToken ct = default);
}

/// <summary>
/// Dual-VIP-aware catalog notification router (Hangfire background job target + direct test entry point).
/// Strictly enforces:
///   1. PlatformVipEarlyAccess (active) -> Priority VIP Push to IsPlatformVip=true brokerages ONLY; regular followers get NOTHING until public release.
///   2. MyVipPartnersOnly -> Exclusive notification to Developer's private VIP partners ONLY; non-partners (even Platform VIP!) get NOTHING.
///   3. Public / SummaryOnly (or after Early Access expiry) -> Followers of the developer, and brokers with a client on the project;
///      SummaryOnly NEVER leaks unit codes or exact counts.
///   4. In every mode, a broker with a client on a unit hears when that unit's price or status changes. They already know the unit.
/// </summary>
public sealed class CatalogNotificationFanOutService(
    NotificationsDbContext db,
    ICatalogNotificationReader catalogReader,
    ICrmInterestReader interestReader,
    INotificationAudienceDirectory audienceDirectory,
    INotificationDispatchEngine dispatchEngine,
    TenantContext mutableTenantContext,
    IDateTimeProvider clock,
    ILogger<CatalogNotificationFanOutService> logger) : ICatalogNotificationFanOutService
{
    private const byte VisibilityPublic = 1;
    private const byte VisibilitySummaryOnly = 2;
    private const byte VisibilityMyVipPartnersOnly = 3;
    private const byte VisibilityPlatformVipEarlyAccess = 4;
    private const string ProjectClosed = "closed";
    private const string PricesChanged = "prices";
    private const string StatusChanged = "status";

    public async Task ProcessCatalogUpdateAsync(CatalogProjectUpdatedPayload payload, CancellationToken ct = default)
    {
        var context = await catalogReader.GetProjectNotificationContextAsync(payload.ProjectId, payload.UnitId, ct);
        if (context is null || (!context.IsPublished && payload.Change != ProjectClosed))
        {
            return;
        }

        var now = clock.UtcNow;
        var deepLink = $"/portal/marketplace/projects/{context.ProjectId}";
        var dedupKey = $"cat:{payload.EventId:N}";
        var isAboutKnownUnits = payload.Change is PricesChanged or StatusChanged or ProjectClosed;
        var interested = await interestReader.GetInterestedBrokersAsync(context.DeveloperTenantId, context.ProjectId, ct);
        var told = await TellBrokersOfTheUnitsAsync(context, payload, interested, dedupKey, ct);
        if (payload.OnlyBrokersWithClients)
        {
            return;
        }
        var isEarlyAccessActive = context.EffectiveVisibilityMode == VisibilityPlatformVipEarlyAccess
            && context.EarlyAccessEndsAtUtc.HasValue
            && context.EarlyAccessEndsAtUtc.Value > now;

        // 1. ACTIVE PLATFORM VIP EARLY ACCESS -> Priority Push to Platform VIP Brokerages ONLY!
        if (isEarlyAccessActive)
        {
            var vipAudience = await audienceDirectory.GetAllApprovedBrokerageUsersAsync(vipOnly: true, ct);
            var hoursLeft = Math.Max(1, (int)Math.Ceiling((context.EarlyAccessEndsAtUtc!.Value - now).TotalHours));
            if (isAboutKnownUnits)
            {
                await dispatchEngine.DispatchAsync(Draft(context, payload, dedupKey), Without(vipAudience, told), ct);
                return;
            }

            var draft = new NotificationDraft(
                NotificationType.VipEarlyAccess,
                NotificationPriority.High,
                TitleEn: $"⚡ VIP Early Access: {context.ProjectName}",
                TitleAr: $"⚡ إطلاق مبكر VIP: {context.ProjectName}",
                BodyEn: $"{context.DeveloperName} opened VIP Early Access on {context.ProjectName} ({hoursLeft}h exclusive window before public release).",
                BodyAr: $"أطلقت {context.DeveloperName} وصولاً مبكراً لباقة VIP في مشروع {context.ProjectName} (حصرية لمدة {hoursLeft} ساعة قبل السوق العام).",
                DeepLink: deepLink,
                EntityType: payload.UnitId.HasValue ? "Unit" : "Project",
                EntityId: payload.UnitId ?? context.ProjectId,
                SourceDeveloperTenantId: context.DeveloperTenantId,
                DeduplicationPrefix: dedupKey);

            await dispatchEngine.DispatchAsync(draft, vipAudience, ct);
            return;
        }

        // 2. MY VIP PARTNERS ONLY -> Exclusive alert to Developer's private partner list ONLY!
        if (context.EffectiveVisibilityMode == VisibilityMyVipPartnersOnly)
        {
            if (context.AllowedPartnerBrokerageIds.Count == 0)
            {
                return;
            }

            var partnerAudience = await audienceDirectory.GetActiveUsersByCompaniesAsync(context.AllowedPartnerBrokerageIds, ct);
            if (isAboutKnownUnits)
            {
                await dispatchEngine.DispatchAsync(Draft(context, payload, dedupKey), Without(partnerAudience, told), ct);
                return;
            }

            var draft = new NotificationDraft(
                NotificationType.PrivateVipInventory,
                NotificationPriority.High,
                TitleEn: $"Private VIP Partner Release: {context.ProjectName}",
                TitleAr: $"وحدات حصرية لشركاء VIP: {context.ProjectName}",
                BodyEn: $"{context.DeveloperName} shared exclusive private-partner inventory in {context.ProjectName}.",
                BodyAr: $"شاركت {context.DeveloperName} مخزوناً حصرياً لشركاء VIP الخاصين في مشروع {context.ProjectName}.",
                DeepLink: deepLink,
                EntityType: payload.UnitId.HasValue ? "Unit" : "Project",
                EntityId: payload.UnitId ?? context.ProjectId,
                SourceDeveloperTenantId: context.DeveloperTenantId,
                DeduplicationPrefix: dedupKey);

            await dispatchEngine.DispatchAsync(draft, partnerAudience, ct);
            return;
        }

        // 3. PUBLIC or SUMMARY ONLY (including post-EarlyAccess automatic Public release!) -> Followers and brokers with a client here.
        List<(Guid UserId, Guid TenantId)> followers;
        using (mutableTenantContext.BeginTemporarySystemBypass())
        {
            followers = await db.DeveloperFollows.AsNoTracking().IgnoreQueryFilters()
                .Where(f => f.DeveloperTenantId == context.DeveloperTenantId)
                .Select(f => new ValueTuple<Guid, Guid>(f.UserId, f.TenantId))
                .ToListAsync(ct);
        }

        // A change on some units matters to clients on those units, who were told above, and to clients who did not choose a unit yet.
        var isAboutUnits = payload.UnitId.HasValue || payload.UnitIds is not null;
        var withClients = interested.Where(b => !isAboutUnits || b.UnitId is null || b.UnitId == payload.UnitId).Select(b => (b.UserId, b.BrokerageTenantId));
        var recipients = Without(await ActiveAsync(followers.Concat(withClients), ct), told);
        if (recipients.Count == 0)
        {
            return;
        }

        var result = await dispatchEngine.DispatchAsync(Draft(context, payload, dedupKey), recipients, ct);
        logger.LogInformation(
            "Catalog notification fan-out completed for project {ProjectId} ({Change}): {Persisted} in-app, {Push} push",
            context.ProjectId, payload.Change, result.PersistedCount, result.PushAttemptedCount);
    }

    /// <summary>Names the unit to each broker who has a client on it.</summary>
    /// <returns>The people who were told, so that they do not get the general message too.</returns>
    private async Task<HashSet<Guid>> TellBrokersOfTheUnitsAsync(
        CatalogNotificationContext context, CatalogProjectUpdatedPayload payload, IReadOnlyList<InterestedBroker> interested, string dedupKey, CancellationToken ct)
    {
        if (payload.Change is not (PricesChanged or StatusChanged))
        {
            return [];
        }

        var changed = payload.UnitIds?.ToHashSet() ?? (payload.UnitId is { } unitId ? [unitId] : []);
        var told = new HashSet<Guid>();
        foreach (var unit in interested.Where(b => b.UnitId is { } id && changed.Contains(id)).GroupBy(b => b.UnitId!.Value))
        {
            var brokers = await ActiveAsync(unit.Select(b => (b.UserId, b.BrokerageTenantId)), ct);
            var aboutUnit = context with { SafeUnitCode = unit.First().UnitCode };
            await dispatchEngine.DispatchAsync(
                Draft(aboutUnit, payload with { UnitId = unit.Key }, $"{dedupKey}:{unit.Key:N}", namesTheUnit: true), brokers, ct);
            told.UnionWith(brokers.Select(b => b.UserId));
        }

        return told;
    }

    private async Task<IReadOnlyList<AudienceRecipient>> ActiveAsync(IEnumerable<(Guid UserId, Guid TenantId)> people, CancellationToken ct)
    {
        var wanted = people.ToList();
        if (wanted.Count == 0)
        {
            return [];
        }

        var userIds = wanted.Select(p => p.UserId).ToHashSet();
        var active = await audienceDirectory.GetActiveUsersByCompaniesAsync(wanted.Select(p => p.TenantId).Distinct().ToArray(), ct);
        return active.Where(u => userIds.Contains(u.UserId)).ToList();
    }

    private static List<AudienceRecipient> Without(IReadOnlyList<AudienceRecipient> people, HashSet<Guid> told)
        => people.Where(p => !told.Contains(p.UserId)).ToList();

    private static NotificationDraft Draft(CatalogNotificationContext context, CatalogProjectUpdatedPayload payload, string dedupKey, bool namesTheUnit = false)
    {
        var isSummaryOnly = context.EffectiveVisibilityMode == VisibilitySummaryOnly && !namesTheUnit;
        var (type, titleEn, titleAr, bodyEn, bodyAr) = BuildPublicMessage(context, payload, isSummaryOnly);
        var aboutUnit = payload.UnitId.HasValue && !isSummaryOnly;
        return new NotificationDraft(
            type, NotificationPriority.Normal, titleEn, titleAr, bodyEn, bodyAr,
            // A closed project has no page on the market any more.
            DeepLink: payload.Change == ProjectClosed ? "/portal/marketplace/projects" : $"/portal/marketplace/projects/{context.ProjectId}",
            EntityType: aboutUnit ? "Unit" : "Project",
            EntityId: aboutUnit ? payload.UnitId : context.ProjectId,
            SourceDeveloperTenantId: context.DeveloperTenantId,
            DeduplicationPrefix: dedupKey);
    }

    /// <summary>Follows Platform.Modules.Catalog.Domain.UnitStatus.</summary>
    private static (string En, string Ar)? StatusName(byte? status) => status switch
    {
        1 => ("Available", "متاحة"),
        2 => ("Reserved", "محجوزة"),
        3 => ("Sold", "اتباعت"),
        4 => ("Suspended", "موقوفة مؤقتًا"),
        _ => null
    };

    private static (string En, string Ar) StatusBody(CatalogNotificationContext ctx, CatalogProjectUpdatedPayload payload, bool isSummaryOnly)
    {
        if (isSummaryOnly || StatusName(payload.NewStatus) is not { } status)
        {
            return ($"{ctx.DeveloperName} updated unit availability in {ctx.ProjectName}.",
                $"حدّثت {ctx.DeveloperName} حالة توفر الوحدات في مشروع {ctx.ProjectName}.");
        }

        return string.IsNullOrWhiteSpace(ctx.SafeUnitCode)
            ? ($"{payload.UnitCount} units in {ctx.ProjectName} are now {status.En}.",
                $"{payload.UnitCount} وحدات في مشروع {ctx.ProjectName} حالتها دلوقتي: {status.Ar}.")
            : ($"Unit {ctx.SafeUnitCode} in {ctx.ProjectName} is now {status.En}.",
                $"الوحدة {ctx.SafeUnitCode} في مشروع {ctx.ProjectName} حالتها دلوقتي: {status.Ar}.");
    }

    private static (NotificationType Type, string TitleEn, string TitleAr, string BodyEn, string BodyAr) BuildPublicMessage(
        CatalogNotificationContext ctx,
        CatalogProjectUpdatedPayload payload,
        bool isSummaryOnly)
    {
        // SummaryOnly rule: NEVER include unit codes or exact unit counts!
        var unitSuffixEn = !isSummaryOnly && !string.IsNullOrWhiteSpace(ctx.SafeUnitCode)
            ? $" (Unit {ctx.SafeUnitCode})"
            : string.Empty;
        var unitSuffixAr = !isSummaryOnly && !string.IsNullOrWhiteSpace(ctx.SafeUnitCode)
            ? $" (وحدة {ctx.SafeUnitCode})"
            : string.Empty;

        return payload.Change switch
        {
            "published" => (
                NotificationType.NewProjectPublished,
                $"New Project: {ctx.ProjectName}",
                $"مشروع جديد: {ctx.ProjectName}",
                $"{ctx.DeveloperName} published {ctx.ProjectName} on the marketplace.",
                $"نشرت {ctx.DeveloperName} مشروع {ctx.ProjectName} في السوق العقاري."),

            "public" => (
                payload.UnitCount > 0 ? NotificationType.NewUnitPublished : NotificationType.NewProjectPublished,
                $"Now Open to Marketplace: {ctx.ProjectName}",
                $"متاح الآن في السوق العام: {ctx.ProjectName}",
                $"{ctx.DeveloperName}'s inventory in {ctx.ProjectName} is now open to all approved brokerages.",
                $"أصبح مخزون {ctx.DeveloperName} في مشروع {ctx.ProjectName} متاحاً الآن لجميع شركات التسويق المعتمدة."),

            "unit_created" => (
                NotificationType.NewUnitPublished,
                $"New Unit in {ctx.ProjectName}",
                $"وحدة جديدة في {ctx.ProjectName}",
                $"{ctx.DeveloperName} listed new inventory in {ctx.ProjectName}{unitSuffixEn}.",
                $"أضافت {ctx.DeveloperName} وحدة جديدة في مشروع {ctx.ProjectName}{unitSuffixAr}."),

            PricesChanged => (
                NotificationType.UnitPriceUpdated,
                $"Price Update: {ctx.ProjectName}",
                $"تحديث أسعار: {ctx.ProjectName}",
                $"{ctx.DeveloperName} updated pricing in {ctx.ProjectName}{unitSuffixEn}.",
                $"حدّثت {ctx.DeveloperName} الأسعار في مشروع {ctx.ProjectName}{unitSuffixAr}."),

            StatusChanged => (
                NotificationType.UnitStatusChanged,
                $"Availability Updated: {ctx.ProjectName}",
                $"تحديث توفر الوحدات: {ctx.ProjectName}",
                StatusBody(ctx, payload, isSummaryOnly).En,
                StatusBody(ctx, payload, isSummaryOnly).Ar),

            ProjectClosed => (
                NotificationType.NewActivity,
                $"Closed: {ctx.ProjectName}",
                $"مشروع {ctx.ProjectName} اتقفل",
                $"{ctx.DeveloperName} took {ctx.ProjectName} off the marketplace.",
                $"{ctx.DeveloperName} شالت مشروع {ctx.ProjectName} من السوق العقاري."),

            "offer" => (
                NotificationType.SpecialOfferPublished,
                $"Special Offer: {ctx.ProjectName}",
                $"عرض خاص: {ctx.ProjectName}",
                $"{ctx.DeveloperName} launched a new special offer on {ctx.ProjectName}.",
                $"أطلقت {ctx.DeveloperName} عرضاً خاصاً جديداً على مشروع {ctx.ProjectName}."),

            "post" => (
                NotificationType.NewDeveloperPost,
                $"New Update from {ctx.DeveloperName}",
                $"تحديث جديد من {ctx.DeveloperName}",
                $"{ctx.DeveloperName} published a new post on {ctx.ProjectName}.",
                $"نشرت {ctx.DeveloperName} منشوراً جديداً حول مشروع {ctx.ProjectName}."),

            _ => (
                NotificationType.NewActivity,
                $"Update on {ctx.ProjectName}",
                $"تحديث في {ctx.ProjectName}",
                $"{ctx.DeveloperName} posted an update on {ctx.ProjectName}.",
                $"أضافت {ctx.DeveloperName} تحديثاً على مشروع {ctx.ProjectName}.")
        };
    }
}

public sealed class CatalogProjectUpdatedOutboxHandler(
    ICatalogNotificationFanOutService fanOutService,
    IBackgroundJobClient? hangfireJobs = null) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => "catalog.project.updated";

    public Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<CatalogProjectUpdatedPayload>(payloadJson, JsonOptions);
        if (payload is null)
        {
            return Task.CompletedTask;
        }

        if (hangfireJobs is not null)
        {
            hangfireJobs.Enqueue<ICatalogNotificationFanOutService>(svc => svc.ProcessCatalogUpdateAsync(payload, CancellationToken.None));
            return Task.CompletedTask;
        }

        return fanOutService.ProcessCatalogUpdateAsync(payload, cancellationToken);
    }
}

public sealed class CompanyApprovalNotificationHandler(
    INotificationAudienceDirectory audienceDirectory,
    INotificationDispatchEngine dispatchEngine) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => "identity.company.status_changed";

    private sealed record CompanyStatusPayload(Guid EventId, Guid CompanyId, string CompanyName, byte NewStatus);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<CompanyStatusPayload>(payloadJson, JsonOptions);
        if (payload is null || payload.NewStatus != 3) // 3 = Approved
        {
            return;
        }

        var owners = await audienceDirectory.GetCompanyOwnerUsersAsync(payload.CompanyId, cancellationToken);
        if (owners.Count == 0)
        {
            return;
        }

        var draft = new NotificationDraft(
            NotificationType.CompanyApproval,
            NotificationPriority.High,
            TitleEn: "Company Account Approved",
            TitleAr: "تمت الموافقة على حساب شركتك",
            BodyEn: $"{payload.CompanyName} has been verified and activated. Your workspace is ready.",
            BodyAr: $"تم توثيق وتفعيل حساب {payload.CompanyName} بنجاح. مساحة العمل الخاصة بك جاهزة الآن.",
            DeepLink: "/portal",
            EntityType: "Company",
            EntityId: payload.CompanyId,
            SourceDeveloperTenantId: null,
            DeduplicationPrefix: $"company-approved:{payload.EventId:N}");

        await dispatchEngine.DispatchAsync(draft, owners, cancellationToken);
    }
}

public sealed class EmployeeLifecyclePushRevocationHandler(IPushDeviceRevoker pushDeviceRevoker) : IOutboxEventHandler
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public string EventType => "teams.employee.lifecycle_changed";

    private sealed record EmployeeLifecyclePayload(Guid UserId, string ChangeType);

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<EmployeeLifecyclePayload>(payloadJson, JsonOptions);
        if (payload is null)
        {
            return;
        }

        if (string.Equals(payload.ChangeType, "DEACTIVATED", StringComparison.OrdinalIgnoreCase)
            || string.Equals(payload.ChangeType, "DELETED", StringComparison.OrdinalIgnoreCase))
        {
            await pushDeviceRevoker.RevokeAllForUserAsync(payload.UserId, cancellationToken);
        }
    }
}
