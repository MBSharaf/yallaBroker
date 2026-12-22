using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;

namespace Platform.Modules.Marketplace.Application;

public sealed class LaunchBoostFulfillment(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    TenantContext tenantContext,
    IDateTimeProvider clock) : ILaunchBoostFulfillment
{
    public async Task<bool> IsProjectEligibleAsync(Guid developerTenantId, Guid projectId, CancellationToken cancellationToken = default)
        => await catalog.GetSponsorableProjectInfoAsync(projectId, cancellationToken) is { } project
            && project.DeveloperTenantId == developerTenantId
            && CanBeSponsored(project);

    public async Task EnsureCampaignAsync(PaidLaunchBoost boost, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        if (await db.SponsoredCampaigns.IgnoreQueryFilters()
            .AnyAsync(c => c.PaymentTransactionId == boost.PaymentTransactionId, cancellationToken))
        {
            return;
        }

        var now = clock.UtcNow;
        var campaign = SponsoredCampaign.Create(
            boost.DeveloperTenantId,
            SponsoredTargetType.Project,
            boost.ProjectId,
            pinnedPostId: null,
            targetCommunityId: null,
            badgeLabelEn: null,
            badgeLabelAr: null,
            now,
            now.AddDays(boost.DurationDays),
            boost.PurchasedByUserId);
        campaign.LinkPayment(boost.PaymentTransactionId, boost.IncludedPushes, boost.IncludesPinnedPost);

        // The project may have been hidden between checkout and payment. An admin resumes a paused campaign.
        var project = await catalog.GetSponsorableProjectInfoAsync(boost.ProjectId, cancellationToken);
        if (project is not null && CanBeSponsored(project))
        {
            campaign.Activate();
        }
        else
        {
            campaign.Pause();
        }

        db.SponsoredCampaigns.Add(campaign);
        Audit("SponsoredCampaign.Purchased", campaign);
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task EndCampaignAsync(Guid paymentTransactionId, CancellationToken cancellationToken = default)
    {
        using var bypass = tenantContext.BeginTemporarySystemBypass();
        var campaign = await db.SponsoredCampaigns
            .FirstOrDefaultAsync(c => c.PaymentTransactionId == paymentTransactionId, cancellationToken);
        if (campaign is null || campaign.Status == SponsoredCampaignStatus.Ended)
        {
            return;
        }

        campaign.End();
        if (campaign is { PinnedPostId: { } postId, TargetCommunityId: { } communityId })
        {
            var pin = await db.CommunityPosts
                .FirstOrDefaultAsync(p => p.CommunityId == communityId && p.PostId == postId, cancellationToken);
            pin?.SetPinned(false, null);
        }

        Audit("SponsoredCampaign.EndedByRefund", campaign);
        await db.SaveChangesAsync(cancellationToken);
    }

    private static bool CanBeSponsored(SponsorableProjectInfo project)
        => project is { IsDeveloperApproved: true, IsPublished: true, IsPublicOrSummaryOnly: true };

    private void Audit(string action, SponsoredCampaign campaign)
        => db.AddAuditEntry(clock, new AuditEntry(
            action,
            nameof(SponsoredCampaign),
            campaign.Id.ToString(),
            OverrideTenantId: campaign.DeveloperTenantId,
            OverrideActorType: ActorType.SystemWorker,
            NewValuesJson: AuditJson.Serialize(new { campaign.PaymentTransactionId, campaign.IncludedPushes, campaign.IncludesPinnedPost, campaign.Status, campaign.EndsAtUtc })));
}
