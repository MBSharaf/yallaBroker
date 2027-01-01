using Platform.Shared.Primitives;

namespace Platform.Modules.Catalog.Application;

internal static class CatalogErrors
{
    public static Error ProjectLimitReached(int maxProjects) => Error.Conflict(
        "PROJECT_LIMIT_REACHED", $"Your plan includes {maxProjects} projects. Upgrade the plan to add more.");

    public static readonly Error ProjectNotFound = Error.NotFound("PROJECT_NOT_FOUND", "The project does not exist.");
    public static readonly Error UnitNotFound = Error.NotFound("UNIT_NOT_FOUND", "The unit does not exist.");
    public static readonly Error ImportNotFound = Error.NotFound("IMPORT_NOT_FOUND", "The price sheet does not exist.");
    public static readonly Error BrokerageNotFound = Error.NotFound("BROKERAGE_NOT_FOUND", "The brokerage does not exist.");
    public static readonly Error ProjectNameTaken = Error.Conflict("PROJECT_NAME_TAKEN", "A project with this name already exists.");
    public static readonly Error UnitCodeTaken = Error.Conflict("UNIT_CODE_TAKEN", "A unit with this code already exists in the project.");
    public static readonly Error UnitChanged = Error.Conflict("UNIT_ROWVERSION_CONFLICT", "Someone changed this unit a moment ago. Reload it and try again.");
    public static readonly Error ProjectChanged = Error.Conflict("PROJECT_ROWVERSION_CONFLICT", "Someone changed this project a moment ago. Reload it and try again.");
    public static readonly Error ProjectHasDeals = Error.Conflict("PROJECT_HAS_RESERVED_OR_SOLD_UNITS", "A project with reserved or sold units cannot be deleted. Archive it instead.");
    public static readonly Error UnitHasDeal = Error.Conflict("UNIT_RESERVED_OR_SOLD", "A reserved or sold unit cannot be deleted.");
    public static readonly Error NotPublic = Error.Conflict("CONTENT_NOT_PUBLIC", "Only published projects that every brokerage can see may go into a WhatsApp message.");
    public static readonly Error Forbidden = Error.Forbidden("ACCESS_FORBIDDEN", "You do not have permission for this.");
    public static readonly Error InvalidDuration = Error.Validation("INVALID_EARLY_ACCESS_DURATION", "Early access lasts 24 or 48 hours.");
    public static readonly Error PostNotFound = Error.NotFound("POST_NOT_FOUND", "The post does not exist.");
    public static readonly Error OfferNotFound = Error.NotFound("OFFER_NOT_FOUND", "The offer does not exist.");
    public static readonly Error AssetNotFound = Error.NotFound("ASSET_NOT_FOUND", "The file does not exist.");
    public static readonly Error GrantNotFound = Error.NotFound("GRANT_NOT_FOUND", "The visibility grant does not exist.");
    public static readonly Error InvalidFileType = Error.Validation("INVALID_FILE_TYPE", "Only JPEG, PNG, WebP images and PDF files are allowed.");
    public static readonly Error ImageRequired = Error.Validation("IMAGE_REQUIRED", "Only JPEG, PNG or WebP images are allowed for this slot.");
    public static readonly Error FileTooLarge = Error.Validation("FILE_TOO_LARGE", "The file exceeds the 15 MB limit.");
    public static readonly Error DrawingsNotFound = Error.NotFound("DRAWINGS_NOT_FOUND", "The drawings do not exist. They were deleted, or a newer file took their place.");
    public static readonly Error TooManyDrawings = Error.Validation("TOO_MANY_DRAWINGS", "A project holds at most 200 pages of drawings.");
    public static readonly Error DrawingSignature = Error.Unauthorized("WEBHOOK_SIGNATURE_INVALID", "The key, the time or the signature is wrong.");
    public static Error DrawingShape(string detail) => Error.Validation("DRAWING_RESULT_INVALID", detail);
    public static readonly Error FileNotUploaded = Error.Validation("FILE_NOT_UPLOADED", "Upload the file to the signed URL before attaching it.");
    public static readonly Error FileContentMismatch = Error.Validation("FILE_CONTENT_MISMATCH", "The uploaded file content does not match its declared type.");
    public static readonly Error InvalidStorageKey = Error.Forbidden("INVALID_STORAGE_KEY", "Storage key does not belong to this company.");
    public static readonly Error InvalidSchedule = Error.Validation("INVALID_SCHEDULE", "Scheduled posts require a future date and time.");
    public static readonly Error ProjectHiddenByPlatform = Error.Conflict("PROJECT_HIDDEN_BY_PLATFORM", "The platform team hid this project. Contact support to publish it again.");
    public static readonly Error SoldUnitBlocked = Error.Conflict("SOLD_UNIT_REOPEN_BLOCKED", "One or more selected units are Sold. Pass allowReopenSold to change them.");
    public static readonly Error InvalidBulkUpdate = Error.Validation("INVALID_BULK_UPDATE", "Provide at least one change and do not combine percent and fixed price deltas.");
}
