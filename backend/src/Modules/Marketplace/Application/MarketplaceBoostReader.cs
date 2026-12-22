using Microsoft.EntityFrameworkCore;
using Platform.Modules.Marketplace.Domain;
using Platform.Modules.Marketplace.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Marketplace.Application;

/// <summary>
/// Read-only Sponsored Campaign &amp; Community audience context owned by Marketplace
/// for SponsoredLaunchBoost notification dispatch.
/// </summary>
public sealed class MarketplaceBoostReader(
    MarketplaceDbContext db,
    IMarketplaceCatalogReader catalog,
    ICompanyDirectory companies) : IMarketplaceBoostReader
{
    public async Task<SponsoredBoostCampaignContext?> GetCampaignBoostContextAsync(
        Guid campaignId,
        CancellationToken cancellationToken = default)
    {
        var campaign = await db.SponsoredCampaigns.AsNoTracking()
            .Where(c => c.Id == campaignId)
            .Select(c => new
            {
                c.Id,
                c.DeveloperTenantId,
                c.TargetId,
                c.BadgeLabelEn,
                c.BadgeLabelAr,
                c.TargetCommunityId,
                c.Status,
                c.StartsAtUtc,
                c.EndsAtUtc
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (campaign is null)
        {
            return null;
        }

        var projectInfo = await catalog.GetSponsorableProjectInfoAsync(campaign.TargetId, cancellationToken);
        if (projectInfo is null)
        {
            return null;
        }

        var developerName = await companies.GetNameAsync(campaign.DeveloperTenantId, cancellationToken) ?? "Developer";
        var community = campaign.TargetCommunityId.HasValue
            ? await db.Communities.AsNoTracking()
                .Where(c => c.Id == campaign.TargetCommunityId.Value && !c.IsArchived)
                .Select(c => new { c.Slug, c.NameEn, c.NameAr })
                .FirstOrDefaultAsync(cancellationToken)
            : null;

        return new SponsoredBoostCampaignContext(
            CampaignId: campaign.Id,
            DeveloperTenantId: campaign.DeveloperTenantId,
            DeveloperName: developerName,
            ProjectId: projectInfo.ProjectId,
            ProjectName: projectInfo.Name,
            BadgeLabelEn: campaign.BadgeLabelEn,
            BadgeLabelAr: campaign.BadgeLabelAr,
            TargetCommunityId: campaign.TargetCommunityId,
            TargetCommunitySlug: community?.Slug,
            TargetCommunityNameEn: community?.NameEn,
            TargetCommunityNameAr: community?.NameAr,
            IsActive: campaign.Status == SponsoredCampaignStatus.Active && projectInfo.IsDeveloperApproved && projectInfo.IsPublished && projectInfo.IsPublicOrSummaryOnly,
            StartsAtUtc: campaign.StartsAtUtc,
            EndsAtUtc: campaign.EndsAtUtc);
    }

    public async Task<IReadOnlyList<Guid>> GetDeveloperIdsInCommunityAsync(
        Guid communityId,
        CancellationToken cancellationToken = default)
    {
        var postDevelopers = await db.CommunityPosts.AsNoTracking()
            .Where(cp => cp.CommunityId == communityId)
            .Select(cp => cp.DeveloperTenantId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var campaignDevelopers = await db.SponsoredCampaigns.AsNoTracking()
            .Where(c => c.TargetCommunityId == communityId)
            .Select(c => c.DeveloperTenantId)
            .Distinct()
            .ToListAsync(cancellationToken);

        return postDevelopers.Union(campaignDevelopers).Distinct().ToList();
    }
}
