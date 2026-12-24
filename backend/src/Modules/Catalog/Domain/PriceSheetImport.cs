using Platform.Shared.Entities;

namespace Platform.Modules.Catalog.Domain;

public enum ImportStatus : byte { PreviewReady = 2, Committed = 3, Cancelled = 5 }

public enum ImportRowKind : byte { New = 1, Changed = 2, Unchanged = 3, Error = 4 }

/// <summary>An uploaded price sheet waiting for the developer's decision. Nothing reaches Units before Confirm.</summary>
public sealed class PriceSheetImport : BaseEntity, ITenantOwned, IHasRowVersion
{
    public Guid TenantId { get; set; }
    public Guid ProjectId { get; private set; }
    public string FileName { get; private set; } = string.Empty;
    public ImportStatus Status { get; private set; } = ImportStatus.PreviewReady;
    /// <summary>JSON string array: the column titles of the file.</summary>
    public string HeadersJson { get; private set; } = "[]";
    /// <summary>JSON object: our field name to a column title.</summary>
    public string MappingJson { get; private set; } = "{}";
    public DateTime? CommittedAtUtc { get; private set; }
    public byte[] RowVersion { get; set; } = [];
    public ICollection<PriceSheetImportRow> Rows { get; } = [];

    private PriceSheetImport() { }

    public static PriceSheetImport Create(Guid tenantId, Guid projectId, string fileName, string headersJson)
        => new() { TenantId = tenantId, ProjectId = projectId, FileName = fileName, HeadersJson = headersJson };

    /// <summary>Whether the AI of the platform team recognized columns that our own dictionary did not know.</summary>
    public bool ReadByAi { get; private set; }

    public void MarkReadByAi() => ReadByAi = true;

    public void SetMapping(string mappingJson) => MappingJson = mappingJson;

    public void MarkCommitted(DateTime utcNow)
    {
        Status = ImportStatus.Committed;
        CommittedAtUtc = utcNow;
    }

    public void Cancel() => Status = ImportStatus.Cancelled;
}

public sealed class PriceSheetImportRow : ITenantOwned
{
    public Guid Id { get; init; } = Guid.CreateVersion7();
    public Guid TenantId { get; set; }
    public Guid ImportId { get; init; }
    public int RowNumber { get; init; }
    /// <summary>JSON string array: the cleaned cells, kept so that a corrected mapping needs no second upload.</summary>
    public string CellsJson { get; init; } = "[]";

    public ImportRowKind Kind { get; set; }
    public Guid? UnitId { get; set; }
    /// <summary>The unit's version when the preview was made. Confirm fails if it moved on.</summary>
    public byte[]? UnitRowVersion { get; set; }
    /// <summary>JSON of <c>ParsedRow</c>.</summary>
    public string? ParsedJson { get; set; }
    public string? ErrorCode { get; set; }
}
