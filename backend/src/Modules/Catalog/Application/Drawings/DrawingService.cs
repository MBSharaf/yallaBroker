using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application.Drawings;

/// <summary>The PDF of a project, for its developer. The app sends every page as a picture; nothing else is asked of the developer.</summary>
public sealed class DrawingService(CatalogDbContext db, ITenantContext tenant, IDateTimeProvider clock, IObjectStorage storage, DrawingSettings settings)
{
    private const string PageType = "image/jpeg";
    private const string StorageArea = "drawings";
    private const int MaxPagesPerProject = 200;
    private static readonly TimeSpan AbandonedAfter = TimeSpan.FromDays(1);

    public async Task<Result<ProjectDrawingsDto>> GetAsync(Guid projectId, CancellationToken ct)
    {
        if (!await db.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, ct))
        {
            return CatalogErrors.ProjectNotFound;
        }

        var pages = await db.DrawingPages.AsNoTracking().Where(p => p.ProjectId == projectId && p.Status != DrawingPageStatus.Uploading).ToListAsync(ct);
        var units = await UnitsOf(db.Units.AsNoTracking(), projectId).ToListAsync(ct);
        // Nothing is private to its own developer.
        var book = new DrawingBook(pages, units.ConvertAll(u => u with { IsOpen = true }), UrlOf);
        var models = book.Groups.Values.Select(g => new ModelDrawingDto(Text.OrNull(g.Unit.ModelCode), g.Unit.Bedrooms, g.Unit.AreaSqm, g.Count, book.DrawingOf(g.Unit)))
            .OrderBy(m => m.Code is null).ThenBy(m => m.Code).ThenBy(m => m.AreaSqm).ToList();
        var jobs = pages.GroupBy(p => p.JobId).Select(job => new DrawingJobDto(job.Key, job.First().FileName, job.Min(p => p.CreatedAtUtc),
                job.OrderBy(p => p.PageNumber).Select(p => new DrawingPageDto(p.Id, p.PageNumber, p.Status, UrlOf(p),
                    DrawingBook.Items(p).Select(i => i.Item.Kind).Distinct().ToList(), p.Error)).ToList()))
            .OrderByDescending(j => j.CreatedAtUtc).ToList();
        return new ProjectDrawingsDto(settings.IsConnected, units.Count, models.Where(m => m.Drawing is not null).Sum(m => m.Units), jobs, models);
    }

    /// <summary>Gives an upload address for every page. Nothing shows until <see cref="FinishAsync"/>.</summary>
    public async Task<Result<StartedDrawings>> StartAsync(Guid projectId, StartDrawingsRequest request, CancellationToken ct)
    {
        var tenantId = tenant.TenantId!.Value;
        if (!await db.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, ct))
        {
            return CatalogErrors.ProjectNotFound;
        }

        var fileName = Path.GetFileName(request.FileName).Trim();
        var others = await db.DrawingPages.CountAsync(p => p.ProjectId == projectId && p.FileName != fileName, ct);
        if (others + request.Pages.Count > MaxPagesPerProject)
        {
            return CatalogErrors.TooManyDrawings;
        }

        var jobId = Guid.CreateVersion7();
        var started = new List<StartedDrawingPage>();
        foreach (var page in request.Pages)
        {
            var key = AllowedFileRules.NewTenantKey(tenantId, StorageArea, "page", PageType);
            var upload = storage.CreateObjectUploadUrl(key, PageType, clock.UtcNow);
            var row = DrawingPage.Create(tenantId, projectId, jobId, fileName, page.Number, request.Pages.Count, key, page.Width, page.Height, page.Text);
            db.DrawingPages.Add(row);
            started.Add(new StartedDrawingPage(row.Id, page.Number,
                new PresignAssetResponse(upload.StorageKey, upload.Url, upload.Method, upload.ExpiresAtUtc, upload.RequiredHeaders)));
        }

        await db.SaveChangesAsync(ct);
        return new StartedDrawings(jobId, started);
    }

    /// <summary>Every page is there: they wait to be read, and take the place of an earlier upload with the same name.</summary>
    public async Task<Result> FinishAsync(Guid jobId, CancellationToken ct)
    {
        var pages = await db.DrawingPages.Where(p => p.JobId == jobId).ToListAsync(ct);
        if (pages.Count == 0)
        {
            return Result.Failure(CatalogErrors.DrawingsNotFound);
        }

        if (pages.All(p => p.Status != DrawingPageStatus.Uploading))
        {
            return Result.Success();
        }

        foreach (var page in pages)
        {
            var stored = await storage.InspectObjectAsync(page.StorageKey, ct);
            if (stored is null || stored.SizeBytes <= 0)
            {
                return Result.Failure(CatalogErrors.FileNotUploaded);
            }

            if (stored.SizeBytes > AllowedFileRules.MaxMediaBytes || !AllowedFileRules.MatchesMagicBytes(stored.Head, PageType))
            {
                return Result.Failure(CatalogErrors.FileContentMismatch);
            }
        }

        var (projectId, fileName) = (pages[0].ProjectId, pages[0].FileName);
        var old = await db.DrawingPages.Where(p => p.ProjectId == projectId && p.FileName == fileName && p.JobId != jobId).ToListAsync(ct);
        db.DrawingPages.RemoveRange(old);
        pages.ForEach(p => p.Wait());
        db.AddAuditEntry(clock, new AuditEntry("PROJECT_DRAWINGS_UPLOADED", nameof(DrawingPage), jobId.ToString(),
            NewValuesJson: AuditJson.Serialize(new { projectId, fileName, Pages = pages.Count, Replaced = old.Count })));
        await db.SaveChangesAsync(ct);
        await DeleteStoredAsync(old, ct);
        return Result.Success();
    }

    public async Task<Result> DeleteAsync(Guid jobId, CancellationToken ct)
    {
        var pages = await db.DrawingPages.Where(p => p.JobId == jobId).ToListAsync(ct);
        if (pages.Count == 0)
        {
            return Result.Failure(CatalogErrors.DrawingsNotFound);
        }

        db.DrawingPages.RemoveRange(pages);
        db.AddAuditEntry(clock, new AuditEntry("PROJECT_DRAWINGS_DELETED", nameof(DrawingPage), jobId.ToString(),
            AuditJson.Serialize(new { pages[0].ProjectId, pages[0].FileName, Pages = pages.Count })));
        await db.SaveChangesAsync(ct);
        await DeleteStoredAsync(pages, ct);
        return Result.Success();
    }

    /// <summary>Asks again for the pages that could not be read.</summary>
    public async Task<Result> RetryAsync(Guid jobId, CancellationToken ct)
    {
        var pages = await db.DrawingPages.Where(p => p.JobId == jobId).ToListAsync(ct);
        if (pages.Count == 0)
        {
            return Result.Failure(CatalogErrors.DrawingsNotFound);
        }

        pages.Where(p => p.Status == DrawingPageStatus.Failed).ToList().ForEach(p => p.Wait());
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    /// <summary>Takes away uploads that nobody finished: a closed tab, or a page that did not arrive.</summary>
    public static async Task CleanUpAsync(CatalogDbContext db, IObjectStorage storage, DateTime utcNow, CancellationToken ct)
    {
        var old = utcNow - AbandonedAfter;
        var pages = await db.DrawingPages.Where(p => p.Status == DrawingPageStatus.Uploading && p.CreatedAtUtc < old).OrderBy(p => p.CreatedAtUtc).Take(MaxPagesPerProject).ToListAsync(ct);
        if (pages.Count == 0)
        {
            return;
        }

        db.DrawingPages.RemoveRange(pages);
        await db.SaveChangesAsync(ct);
        foreach (var page in pages)
        {
            await storage.DeleteObjectAsync(page.StorageKey, ct);
        }
    }

    public static IQueryable<DrawnUnit> UnitsOf(IQueryable<Unit> units, Guid projectId)
        => units.Where(u => u.ProjectId == projectId && !u.IsDeleted).OrderBy(u => u.Code)
            .Select(u => new DrawnUnit(u.ModelCode, u.Bedrooms, u.Bathrooms, u.AreaSqm, u.Building, u.VisibilityMode == VisibilityMode.Public));

    private string UrlOf(DrawingPage page) => storage.CreateObjectDownloadUrl(page.StorageKey, clock.UtcNow).Url;

    private async Task DeleteStoredAsync(IEnumerable<DrawingPage> pages, CancellationToken ct)
    {
        foreach (var page in pages)
        {
            await storage.DeleteObjectAsync(page.StorageKey, ct);
        }
    }
}
