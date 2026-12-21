using Microsoft.EntityFrameworkCore;
using Platform.Modules.Chat.Domain;
using Platform.Modules.Chat.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Chat.Application;

public interface IChatAttachmentService
{
    Task<Result<PrepareChatAttachmentResponse>> PrepareUploadAsync(
        Guid conversationId,
        PrepareChatAttachmentRequest request,
        CancellationToken ct = default);

    Task<Result<ChatAttachmentDto>> ConfirmUploadAsync(
        Guid conversationId,
        Guid attachmentId,
        CancellationToken ct = default);

    ChatAttachmentDto ToDownloadDto(ChatMessageAttachment attachment, DateTime utcNow);
}

/// <summary>
/// Manages S3-compatible presigned uploads, magic-byte inspection, and short-lived presigned downloads
/// for tenant-isolated chat attachments (images, voice notes, audio, documents, and video).
/// </summary>
public sealed class ChatAttachmentService(
    ChatDbContext db,
    IObjectStorage storage,
    ITenantContext tenantContext,
    IDateTimeProvider clock) : IChatAttachmentService
{
    public async Task<Result<PrepareChatAttachmentResponse>> PrepareUploadAsync(
        Guid conversationId,
        PrepareChatAttachmentRequest request,
        CancellationToken ct = default)
    {
        if (!tenantContext.TenantId.HasValue || !tenantContext.UserId.HasValue)
        {
            return Error.Forbidden("AUTH_REQUIRED", "Authentication required.");
        }

        if (!ChatAttachmentRules.IsSupported(request.ContentType))
        {
            return Error.Validation("UNSUPPORTED_FILE_TYPE", "File type is not supported for chat attachments.");
        }

        var maxBytes = ChatAttachmentRules.MaxBytesFor(request.ContentType);
        if (request.SizeBytes <= 0 || request.SizeBytes > maxBytes)
        {
            return Error.Validation("FILE_TOO_LARGE", $"Attachment must be between 1 byte and {maxBytes / (1024 * 1024)} MB.");
        }

        var conversation = await db.Conversations.AsNoTracking()
            .Where(c => c.Id == conversationId)
            .Select(c => new { c.Id, c.DeveloperTenantId, c.BrokerageTenantId, c.State })
            .FirstOrDefaultAsync(ct);

        if (conversation is null)
        {
            return Error.NotFound("CONVERSATION_NOT_FOUND", "Conversation not found.");
        }

        if (conversation.State is ConversationState.Closed or ConversationState.Archived)
        {
            return Error.Conflict("CONVERSATION_CLOSED", "Cannot upload attachments to a closed or archived conversation.");
        }

        var now = clock.UtcNow;
        var kind = (ChatMessageType)(byte)ChatAttachmentRules.ResolveKind(request.ContentType, request.IsVoiceNote);
        var storageKey = ChatAttachmentRules.NewChatStorageKey(conversation.DeveloperTenantId, conversation.Id, request.ContentType);
        var presigned = storage.CreateObjectUploadUrl(storageKey, request.ContentType.Trim().ToLowerInvariant(), now);

        var attachment = ChatMessageAttachment.CreatePending(
            conversation.Id,
            conversation.DeveloperTenantId,
            conversation.BrokerageTenantId,
            tenantContext.UserId.Value,
            storageKey,
            request.FileName,
            request.ContentType,
            request.SizeBytes,
            request.DurationSeconds,
            kind,
            now);

        db.ChatMessageAttachments.Add(attachment);
        await db.SaveChangesAsync(ct);

        return Result<PrepareChatAttachmentResponse>.Success(new PrepareChatAttachmentResponse(
            attachment.Id,
            presigned.StorageKey,
            presigned.Url,
            presigned.Method,
            presigned.ExpiresAtUtc,
            presigned.RequiredHeaders));
    }

    public async Task<Result<ChatAttachmentDto>> ConfirmUploadAsync(
        Guid conversationId,
        Guid attachmentId,
        CancellationToken ct = default)
    {
        var attachment = await db.ChatMessageAttachments
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.ConversationId == conversationId, ct);

        if (attachment is null)
        {
            return Error.NotFound("ATTACHMENT_NOT_FOUND", "Attachment not found.");
        }

        var inspected = await storage.InspectObjectAsync(attachment.StorageKey, ct);
        if (inspected is null)
        {
            return Error.Validation("ATTACHMENT_NOT_UPLOADED", "Uploaded file was not found in storage.");
        }

        var maxBytes = ChatAttachmentRules.MaxBytesFor(attachment.ContentType);
        if (inspected.SizeBytes <= 0 || inspected.SizeBytes > maxBytes)
        {
            await storage.DeleteObjectAsync(attachment.StorageKey, ct);
            return Error.Validation("FILE_TOO_LARGE", "Uploaded file exceeds size limit.");
        }

        if (!ChatAttachmentRules.MatchesMagicBytes(inspected.Head, attachment.ContentType))
        {
            await storage.DeleteObjectAsync(attachment.StorageKey, ct);
            return Error.Validation("INVALID_FILE_SIGNATURE", "Uploaded file content does not match its declared type.");
        }

        var now = clock.UtcNow;
        attachment.MarkVerified(inspected.SizeBytes, now);
        await db.SaveChangesAsync(ct);

        return Result<ChatAttachmentDto>.Success(ToDownloadDto(attachment, now));
    }

    public ChatAttachmentDto ToDownloadDto(ChatMessageAttachment attachment, DateTime utcNow)
    {
        var download = storage.CreateObjectDownloadUrl(attachment.StorageKey, utcNow);
        return new ChatAttachmentDto(
            attachment.Id,
            attachment.MessageId,
            attachment.FileName,
            attachment.ContentType,
            attachment.SizeBytes,
            attachment.DurationSeconds,
            attachment.AttachmentKind,
            download.Url,
            download.ExpiresAtUtc,
            attachment.CreatedAtUtc);
    }
}
