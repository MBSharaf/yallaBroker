using System.Text.Json;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Catalog.Domain;
using Platform.Modules.Catalog.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application.Import;

public sealed record FieldChange(string Field, string? Old, string? New);

public sealed record ImportRowDto(
    int RowNumber, ImportRowKind Kind, string? Code, IReadOnlyList<FieldChange> Changes, bool ReopensUnit, string? ErrorCode);

public sealed record ImportDto(
    Guid Id, Guid ProjectId, string FileName, ImportStatus Status, IReadOnlyList<string> Headers, IReadOnlyDictionary<string, string> Mapping,
    int NewCount, int ChangedCount, int UnchangedCount, int ErrorCount, int MissingFromFileCount, IReadOnlyList<ImportRowDto> Rows);

public sealed record ConfirmImportRequest(bool SkipErrors = false);

public interface IImportService
{
    Task<Result<ImportDto>> UploadAsync(Guid projectId, string fileName, byte[] content, CancellationToken ct = default);
    Task<Result<ImportDto>> GetAsync(Guid id, CancellationToken ct = default);
    Task<Result<ImportDto>> RemapAsync(Guid id, IReadOnlyDictionary<string, string> mapping, CancellationToken ct = default);
    Task<Result> CancelAsync(Guid id, CancellationToken ct = default);
    Task<Result<ImportDto>> ConfirmAsync(Guid id, bool skipErrors, CancellationToken ct = default);
}

/// <summary>Upload, preview, then one all-or-nothing commit.</summary>
public sealed class ImportService(
    CatalogDbContext db,
    ITenantContext tenant,
    IDateTimeProvider clock,
    IValidator<UnitDetails> detailsValidator,
    PriceGuard priceGuard,
    IColumnMappingAdvisor? mappingAdvisor = null) : IImportService
{

    public async Task<Result<ImportDto>> UploadAsync(Guid projectId, string fileName, byte[] content, CancellationToken ct)
    {
        if (!await db.Projects.AsNoTracking().AnyAsync(p => p.Id == projectId, ct))
        {
            return CatalogErrors.ProjectNotFound;
        }

        var read = SheetReader.Read(fileName, content);
        if (read.IsFailure)
        {
            return read.Error;
        }

        var sheet = read.Value;
        var headersJson = JsonSerializer.Serialize(sheet.Headers);
        var import = PriceSheetImport.Create(tenant.TenantId!.Value, projectId, Path.GetFileName(fileName), headersJson);
        foreach (var row in sheet.Rows)
        {
            import.Rows.Add(new PriceSheetImportRow
            {
                TenantId = import.TenantId, ImportId = import.Id, RowNumber = row.Number, CellsJson = JsonSerializer.Serialize(row.Cells)
            });
        }

        // The same sheet layout as last time keeps the mapping this developer confirmed.
        var remembered = await db.PriceSheetImports
            .AsNoTracking()
            .Where(i => i.Status == ImportStatus.Committed && i.HeadersJson == headersJson)
            .OrderByDescending(i => i.CommittedAtUtc)
            .Select(i => i.MappingJson)
            .FirstOrDefaultAsync(ct);
        var mapping = remembered is not null
            ? JsonSerializer.Deserialize<Dictionary<string, string>>(remembered)!
            : mappingAdvisor is not null
                ? await mappingAdvisor.SuggestMappingAsync(import.TenantId, sheet.Headers, sheet.Rows.Take(3).Select(r => r.Cells).ToList(), ct)
                : ColumnMatcher.Match(sheet.Headers);

        db.PriceSheetImports.Add(import);
        await CompareAsync(import, mapping, ct);
        db.AddAuditEntry(clock, new AuditEntry("PRICE_SHEET_UPLOADED", nameof(PriceSheetImport), import.Id.ToString(),
            NewValuesJson: JsonSerializer.Serialize(new { import.FileName, Rows = import.Rows.Count })));
        await db.SaveChangesAsync(ct);
        return await ToDtoAsync(import, ct);
    }

    public async Task<Result<ImportDto>> GetAsync(Guid id, CancellationToken ct)
        => await FindAsync(id, ct) is { } import ? await ToDtoAsync(import, ct) : CatalogErrors.ImportNotFound;

    public async Task<Result<ImportDto>> RemapAsync(Guid id, IReadOnlyDictionary<string, string> mapping, CancellationToken ct)
    {
        if (await FindAsync(id, ct) is not { } import)
        {
            return CatalogErrors.ImportNotFound;
        }

        if (import.Status != ImportStatus.PreviewReady)
        {
            return Closed;
        }

        var headers = HeadersOf(import);
        await CompareAsync(import, mapping.Where(pair => headers.Contains(pair.Value)).ToDictionary(), ct);
        await db.SaveChangesAsync(ct);
        return await ToDtoAsync(import, ct);
    }

    public async Task<Result> CancelAsync(Guid id, CancellationToken ct)
    {
        if (await FindAsync(id, ct) is not { } import)
        {
            return Result.Failure(CatalogErrors.ImportNotFound);
        }

        if (import.Status != ImportStatus.PreviewReady)
        {
            return Result.Failure(Closed);
        }

        import.Cancel();
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    /// <summary>
    /// Writes every row in one SaveChanges, so in one transaction. A unit that changed after the preview,
    /// or a code that a colleague added meanwhile, undoes all of it.
    /// </summary>
    public async Task<Result<ImportDto>> ConfirmAsync(Guid id, bool skipErrors, CancellationToken ct)
    {
        if (await FindAsync(id, ct) is not { } import)
        {
            return CatalogErrors.ImportNotFound;
        }

        if (import.Status == ImportStatus.Committed)
        {
            // A repeated press, or a retry after a lost answer.
            return await ToDtoAsync(import, ct);
        }

        if (import.Status != ImportStatus.PreviewReady)
        {
            return Closed;
        }

        if (!skipErrors && import.Rows.Any(r => r.Kind == ImportRowKind.Error))
        {
            return Error.Conflict("IMPORT_HAS_ERRORS", "Some rows have errors. Correct the file, or confirm that they should be skipped.");
        }

        var changed = import.Rows.Where(r => r.Kind == ImportRowKind.Changed).ToList();
        var ids = changed.Select(r => r.UnitId).ToList();
        var units = await db.Units.Where(u => ids.Contains(u.Id)).ToDictionaryAsync(u => u.Id, ct);
        var stale = changed.FirstOrDefault(r => !units.TryGetValue(r.UnitId!.Value, out var unit) || !unit.RowVersion.AsSpan().SequenceEqual(r.UnitRowVersion));
        if (stale is not null)
        {
            return Conflict(stale.RowNumber);
        }

        var prices = changed.Select(r => (Unit: units[r.UnitId!.Value], ParsedOf(r).Price)).Where(c => c.Price is not null).Select(c => (c.Unit, c.Price!.Value)).ToList();
        if (await priceGuard.CheckAsync(prices, ct) is { } refused)
        {
            return refused;
        }

        var now = clock.UtcNow;
        foreach (var row in changed)
        {
            Apply(units[row.UnitId!.Value], ParsedOf(row), now);
        }

        foreach (var row in import.Rows.Where(r => r.Kind == ImportRowKind.New))
        {
            var parsed = ParsedOf(row);
            var unit = Unit.Create(import.TenantId, import.ProjectId, Merge(null, parsed), parsed.Price!.Value, parsed.Status ?? UnitStatus.Available);
            db.Units.Add(unit);
            AuditUnit("UNIT_CREATED", unit, null, parsed);
        }

        import.MarkCommitted(now);
        var count = import.Rows.Count(r => r.Kind is ImportRowKind.New or ImportRowKind.Changed);
        db.AddAuditEntry(clock, new AuditEntry("PRICE_SHEET_COMMITTED", nameof(PriceSheetImport), import.Id.ToString(),
            NewValuesJson: JsonSerializer.Serialize(new { Units = count })));
        if (count > 0)
        {
            db.AddOutboxEvent(new ProjectUpdatedEvent(Guid.CreateVersion7(), now, import.ProjectId, "prices", count));
        }

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException ex)
        {
            var unitId = ex.Entries.Select(e => (e.Entity as Unit)?.Id).FirstOrDefault(x => x is not null);
            return Conflict(changed.FirstOrDefault(r => r.UnitId == unitId)?.RowNumber);
        }
        catch (DbUpdateException ex) when (ex.IsDuplicateKey())
        {
            return Conflict(null);
        }

        return await ToDtoAsync(import, ct);
    }

    private void Apply(Unit unit, ParsedRow parsed, DateTime now)
    {
        if (parsed.Price is { } price && unit.SetPrice(price, ChangeSource.Import, tenant.UserId, now) is { } priceChange)
        {
            db.UnitPriceHistory.Add(priceChange);
            AuditUnit("UNIT_PRICE_CHANGED", unit, new { Price = priceChange.OldPrice }, new { Price = priceChange.NewPrice });
        }

        if (parsed.Status is { } status && unit.SetStatus(status, ChangeSource.Import, tenant.UserId, now) is { } statusChange)
        {
            db.UnitStatusHistory.Add(statusChange);
            AuditUnit("UNIT_STATUS_CHANGED", unit, new { Status = statusChange.OldStatus }, new { Status = statusChange.NewStatus });
        }

        var before = unit.ToDetails();
        var after = Merge(before, parsed);
        if (after != before)
        {
            unit.Update(after);
            AuditUnit("UNIT_UPDATED", unit, before, after);
        }
    }

    private void AuditUnit(string action, Unit unit, object? before, object after)
        => db.AddAuditEntry(clock, new AuditEntry(action, nameof(Unit), unit.Id.ToString(),
            before is null ? null : JsonSerializer.Serialize(before), JsonSerializer.Serialize(after)));

    private static UnitDetails Merge(UnitDetails? current, ParsedRow row) => new(
        current?.Code ?? row.Code,
        row.Type ?? current?.Type ?? UnitType.Other,
        row.AreaSqm ?? current?.AreaSqm ?? 0,
        row.Bedrooms ?? current?.Bedrooms,
        row.Bathrooms ?? current?.Bathrooms,
        row.Floor ?? current?.Floor,
        row.View ?? current?.View,
        row.Finishing ?? current?.Finishing,
        row.DownPayment ?? current?.DownPayment,
        current?.Description);

    /// <summary>Decides for each row whether it is new, changed, the same, or wrong. Writes to the import only.</summary>
    private async Task CompareAsync(PriceSheetImport import, IReadOnlyDictionary<string, string> mapping, CancellationToken ct)
    {
        import.SetMapping(JsonSerializer.Serialize(mapping));
        var headers = HeadersOf(import);
        var units = await UnitsByCodeAsync(import.ProjectId, ct);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var row in import.Rows.OrderBy(r => r.RowNumber))
        {
            var (parsed, error) = RowParser.Parse(JsonSerializer.Deserialize<string[]>(row.CellsJson)!, mapping, headers);
            var unit = parsed is null ? null : units.GetValueOrDefault(parsed.Code);

            if (parsed is { DownPaymentPercent: { } share, DownPayment: null })
            {
                var basePrice = parsed.Price ?? unit?.Price;
                if (basePrice is { } resolvedPrice)
                {
                    parsed = parsed with { DownPayment = Math.Round(resolvedPrice * share / 100, 2) };
                }
                else
                {
                    error ??= "DOWN_PAYMENT_INVALID";
                }
            }

            error ??= !seen.Add(parsed!.Code) ? "DUPLICATE_CODE" : Validate(parsed, unit);

            row.ParsedJson = parsed is null ? null : JsonSerializer.Serialize(parsed);
            row.ErrorCode = error;
            row.UnitId = unit?.Id;
            row.UnitRowVersion = unit?.RowVersion;
            row.Kind = error is not null ? ImportRowKind.Error
                : unit is null ? ImportRowKind.New
                : Changes(unit, parsed!).Count > 0 ? ImportRowKind.Changed
                : ImportRowKind.Unchanged;
        }
    }

    private string? Validate(ParsedRow row, Unit? unit)
        => unit is null && row.Price is null ? "PRICE_MISSING"
            : unit is null && row.AreaSqm is null ? "AREA_MISSING"
            : detailsValidator.Validate(Merge(unit?.ToDetails(), row)).IsValid ? null
            : "VALUE_OUT_OF_RANGE";

    private static List<FieldChange> Changes(Unit? unit, ParsedRow row)
    {
        var changes = new List<FieldChange>();
        void Compare<T>(string field, T old, T @new)
        {
            if (@new is not null && !EqualityComparer<T>.Default.Equals(old, @new))
            {
                changes.Add(new FieldChange(field, Show(old), Show(@new)));
            }
        }

        Compare(SheetFields.Price, unit?.Price, row.Price);
        Compare(SheetFields.Status, unit?.Status, row.Status);
        Compare(SheetFields.Type, unit?.Type, row.Type);
        Compare(SheetFields.Area, unit?.AreaSqm, row.AreaSqm);
        Compare(SheetFields.DownPayment, unit?.DownPayment, row.DownPayment);
        Compare(SheetFields.Bedrooms, unit?.Bedrooms, row.Bedrooms);
        Compare(SheetFields.Bathrooms, unit?.Bathrooms, row.Bathrooms);
        Compare(SheetFields.Floor, unit?.Floor, row.Floor);
        Compare(SheetFields.View, unit?.View, row.View);
        Compare(SheetFields.Finishing, unit?.Finishing, row.Finishing);
        return changes;
    }

    /// <summary>Enums go out as numbers, like everywhere else in the API.</summary>
    private static string? Show<T>(T value) => value switch
    {
        null => null,
        Enum e => Convert.ToByte(e, System.Globalization.CultureInfo.InvariantCulture).ToString(System.Globalization.CultureInfo.InvariantCulture),
        IFormattable f => f.ToString(value is decimal ? "0.##" : null, System.Globalization.CultureInfo.InvariantCulture),
        _ => value.ToString()
    };

    private async Task<ImportDto> ToDtoAsync(PriceSheetImport import, CancellationToken ct)
    {
        // After a commit the units already hold the new values, so only an open preview shows differences.
        var open = import.Status == ImportStatus.PreviewReady;
        var units = await UnitsByCodeAsync(import.ProjectId, ct);
        var rows = import.Rows.OrderBy(r => r.RowNumber).Select(r =>
        {
            var parsed = r.ParsedJson is null ? null : ParsedOf(r);
            var unit = parsed is null ? null : units.GetValueOrDefault(parsed.Code);
            var changes = open && parsed is not null && r.Kind is ImportRowKind.New or ImportRowKind.Changed ? Changes(r.Kind == ImportRowKind.New ? null : unit, parsed!) : [];
            var reopens = open && parsed?.Status == UnitStatus.Available && unit?.Status is UnitStatus.Reserved or UnitStatus.Sold && r.Kind == ImportRowKind.Changed;
            return new ImportRowDto(r.RowNumber, r.Kind, parsed?.Code, changes, reopens, r.ErrorCode);
        }).ToList();

        var codes = import.Rows.Where(r => r.ParsedJson is not null).Select(r => ParsedOf(r).Code).ToHashSet(StringComparer.OrdinalIgnoreCase);
        int Count(ImportRowKind kind) => rows.Count(r => r.Kind == kind);
        return new ImportDto(
            import.Id, import.ProjectId, import.FileName, import.Status, HeadersOf(import),
            JsonSerializer.Deserialize<Dictionary<string, string>>(import.MappingJson)!,
            Count(ImportRowKind.New), Count(ImportRowKind.Changed), Count(ImportRowKind.Unchanged), Count(ImportRowKind.Error),
            units.Keys.Count(code => !codes.Contains(code)), rows);
    }

    private Task<PriceSheetImport?> FindAsync(Guid id, CancellationToken ct)
        => db.PriceSheetImports.Include(i => i.Rows).FirstOrDefaultAsync(i => i.Id == id, ct);

    private async Task<Dictionary<string, Unit>> UnitsByCodeAsync(Guid projectId, CancellationToken ct)
        => await db.Units.AsNoTracking().Where(u => u.ProjectId == projectId).ToDictionaryAsync(u => u.Code, StringComparer.OrdinalIgnoreCase, ct);

    private static string[] HeadersOf(PriceSheetImport import) => JsonSerializer.Deserialize<string[]>(import.HeadersJson)!;

    private static ParsedRow ParsedOf(PriceSheetImportRow row) => JsonSerializer.Deserialize<ParsedRow>(row.ParsedJson!)!;

    private static Error Closed => Error.Conflict("IMPORT_CLOSED", "This price sheet was already confirmed or cancelled.");

    private static Error Conflict(int? row) => Error.Conflict("IMPORT_CONFLICT", row is null
        ? "The project changed after the preview. Nothing was saved. Upload the file again."
        : $"The unit in row {row} changed after the preview. Nothing was saved. Upload the file again.");
}
