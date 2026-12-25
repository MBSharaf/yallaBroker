using System.Linq.Expressions;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Platform.Modules.Billing.Domain;
using Platform.Modules.Billing.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;

namespace Platform.Modules.Billing.Application;

public sealed class CreatePaymobCheckoutRequestValidator : AbstractValidator<CreatePaymobCheckoutRequest>
{
    public CreatePaymobCheckoutRequestValidator()
    {
        RuleFor(x => x.PlanCode).NotEmpty().MaximumLength(40);
        RuleFor(x => x.Quantity).InclusiveBetween(1, 500);
        // The stored key also holds the company id, in a column of 120 characters.
        RuleFor(x => x.IdempotencyKey).MaximumLength(80);
    }
}

public interface IPaymobCheckoutService
{
    Task<Result<PaymobCheckoutResponse>> CreateCheckoutAsync(CreatePaymobCheckoutRequest request, CancellationToken ct = default);
    Task<Result<PaymobWebhookProcessResult>> ProcessWebhookAsync(string rawBodyJson, string? queryHmac, CancellationToken ct = default);
    Task<Result<PaymobWebhookProcessResult>> SimulateSandboxSuccessAsync(Guid transactionId, CancellationToken ct = default);
    Task<Result<TenantSubscriptionDto?>> GetMySubscriptionAsync(CancellationToken ct = default);
    Task<Result<PagedResult<PaymentTransactionDto>>> ListMyTransactionsAsync(int page, int pageSize, CancellationToken ct = default);
    Task<Result<PaymentTransactionDto>> GetMyTransactionByIdAsync(Guid transactionId, CancellationToken ct = default);
}

public sealed class PaymobCheckoutService(
    BillingDbContext db,
    IGeoRegionResolver regionResolver,
    IBillingFulfillmentService fulfillment,
    ILaunchBoostFulfillment boosts,
    CompanyEntitlementService entitlements,
    ICompanyBillingProfileReader companies,
    IHttpClientFactory httpClientFactory,
    IOptions<PaymobOptions> optionsAccessor,
    IHostEnvironment environment,
    ITenantContext tenantContext,
    TenantContext mutableTenantContext,
    IDiscountCodeService discounts,
    IDateTimeProvider clock,
    ILogger<PaymobCheckoutService> logger) : IPaymobCheckoutService
{
    public const string HttpClientName = "PaymobIntentionApi";
    private const int MaxMonthsPerPayment = 12;
    private const int MaxWebhookAttempts = 3;

    internal static readonly Expression<Func<PaymentTransaction, PaymentTransactionDto>> TransactionProjection = t => new PaymentTransactionDto(
        t.Id, t.PlanCode, t.Quantity, t.RegionCode, t.CurrencyCode,
        t.ExpectedAmountCents, t.PaidAmountCents, t.Status,
        t.PaymobIntentionId, t.PaymobTransactionId, t.FailureReason,
        t.CreatedAtUtc, t.CompletedAtUtc, t.DiscountCode);

    public async Task<Result<PaymobCheckoutResponse>> CreateCheckoutAsync(
        CreatePaymobCheckoutRequest request,
        CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        // Strict KYC Country Lock — NEVER trust client IP or client-supplied prices during checkout!
        var region = await regionResolver.ResolveAuthoritativeForTenantCheckoutAsync(ct);
        if (region is null)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        var normalizedCode = request.PlanCode.Trim().ToUpperInvariant();
        var idempotencyKey = string.IsNullOrWhiteSpace(request.IdempotencyKey)
            ? $"paymob:{tenantId:N}:{normalizedCode}:{Guid.CreateVersion7():N}"
            : $"{tenantId:N}:{request.IdempotencyKey.Trim()}";

        // Idempotent replay: return existing Pending checkout session if same idempotency key already created
        var existingTx = await db.PaymentTransactions.AsNoTracking()
            .FirstOrDefaultAsync(t => t.IdempotencyKey == idempotencyKey, ct);
        if (existingTx is not null && !string.IsNullOrWhiteSpace(existingTx.CheckoutUrl))
        {
            return new PaymobCheckoutResponse(
                existingTx.Id,
                existingTx.PlanCode,
                existingTx.RegionCode,
                existingTx.CurrencyCode,
                existingTx.ExpectedAmountCents,
                existingTx.PaymobIntentionId ?? string.Empty,
                existingTx.CheckoutUrl,
                IsSandboxAllowed(optionsAccessor.Value));
        }

        var regionalPrice = await db.RegionalPlanPrices.AsNoTracking()
            .Include(rp => rp.Plan)
            .FirstOrDefaultAsync(rp =>
                rp.IsActive
                && rp.Plan.IsActive
                && rp.Plan.PlanCode == normalizedCode
                && rp.RegionCode == region.RegionCode, ct);

        if (regionalPrice is null)
        {
            return BillingErrors.PlanNotFound;
        }

        // Validate audience compatibility (Developers cannot buy Brokerage plans & vice-versa)
        if (regionalPrice.Plan.AudienceType == BillingAudienceType.Developer && tenantContext.CompanyType != CompanyType.Developer)
        {
            return BillingErrors.AudienceMismatch;
        }

        if (regionalPrice.Plan.AudienceType == BillingAudienceType.Brokerage && tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return BillingErrors.AudienceMismatch;
        }

        if (regionalPrice.Plan.AudienceType == BillingAudienceType.LaunchBoost && tenantContext.CompanyType != CompanyType.Developer)
        {
            return BillingErrors.AudienceMismatch;
        }

        if (regionalPrice.Plan.PlanCode == BillingPlanCodes.BrokerageSeat && tenantContext.CompanyType != CompanyType.Brokerage)
        {
            return BillingErrors.AudienceMismatch;
        }

        if (regionalPrice.Plan.PlanCode == BillingPlanCodes.DeveloperSeat && tenantContext.CompanyType != CompanyType.Developer)
        {
            return BillingErrors.AudienceMismatch;
        }

        if (regionalPrice.ActualAmount <= 0m)
        {
            return BillingErrors.FreePlanNoCheckout;
        }

        var isBoost = regionalPrice.Plan.AudienceType == BillingAudienceType.LaunchBoost;
        if ((isBoost || regionalPrice.Plan.AudienceType == BillingAudienceType.AddOn)
            && await entitlements.FindStopAsync(tenantId, ct) is { } stopped)
        {
            // A stopped company cannot use an extra, so it must not pay for one before the plan.
            return stopped;
        }

        var maxQuantity = regionalPrice.Plan.AudienceType switch
        {
            BillingAudienceType.LaunchBoost => 1,
            BillingAudienceType.AddOn => int.MaxValue,
            _ => MaxMonthsPerPayment
        };
        if (request.Quantity > maxQuantity)
        {
            return BillingErrors.QuantityNotAllowed;
        }

        if (isBoost)
        {
            if (request.TargetProjectId is not { } projectId)
            {
                return BillingErrors.BoostProjectRequired;
            }

            if (!await boosts.IsProjectEligibleAsync(tenantId, projectId, ct))
            {
                return BillingErrors.BoostProjectIneligible;
            }
        }

        // CRITICAL Marketing Anchor Rule: ActualAmount is ALREADY the final post-discount charge (NEVER apply -25% again!).
        var amountCents = regionalPrice.ToMinorUnits(request.Quantity);
        string? discountCode = null;
        if (!string.IsNullOrWhiteSpace(request.DiscountCode))
        {
            var discount = await discounts.FindUsableAsync(request.DiscountCode, regionalPrice.Plan, tenantId, ct);
            if (discount.IsFailure)
            {
                return discount.Error;
            }

            amountCents = discount.Value.Apply(amountCents);
            discountCode = discount.Value.Code;
        }

        var now = clock.UtcNow;

        var tx = PaymentTransaction.CreatePending(
            tenantId,
            regionalPrice.PricingPlanId,
            regionalPrice.Plan.PlanCode,
            request.Quantity,
            regionalPrice.RegionCode,
            regionalPrice.CurrencyCode,
            amountCents,
            idempotencyKey,
            now,
            isBoost ? request.TargetProjectId : null,
            discountCode);

        db.PaymentTransactions.Add(tx);
        await db.SaveChangesAsync(ct);

        var options = optionsAccessor.Value;
        var regionCfg = options.GetRegionSettings(region.RegionCode);
        var useSandbox = IsSandboxAllowed(options);

        string intentionId;
        string? orderId = null;
        string checkoutUrl;

        if (useSandbox)
        {
            intentionId = $"pi_sandbox_{tx.Id:N}";
            orderId = $"ord_sandbox_{tx.Id:N}";
            var baseRedirect = options.CheckoutRedirectBaseUrl.TrimEnd('/');
            checkoutUrl = $"{baseRedirect}/billing/success?tx={tx.Id:D}&sandbox=1";
        }
        else
        {
            var intentionResult = await CallPaymobIntentionApiAsync(tx, regionalPrice.Plan, regionCfg, options, ct);
            if (intentionResult.IsFailure)
            {
                tx.MarkFailed(null, intentionResult.Error.Message, null, clock.UtcNow);
                await db.SaveChangesAsync(ct);
                return intentionResult.Error;
            }

            (intentionId, orderId, checkoutUrl) = intentionResult.Value;
        }

        tx.AttachIntention(intentionId, orderId, checkoutUrl, clock.UtcNow);
        db.AddAuditEntry(clock, new AuditEntry(
            "Billing.PaymobCheckoutCreated",
            nameof(PaymentTransaction),
            tx.Id.ToString(),
            NewValuesJson: AuditJson.Serialize(new
            {
                tx.PlanCode,
                tx.RegionCode,
                tx.CurrencyCode,
                tx.ExpectedAmountCents,
                IsSandbox = useSandbox
            })));
        await db.SaveChangesAsync(ct);

        return new PaymobCheckoutResponse(
            tx.Id,
            tx.PlanCode,
            tx.RegionCode,
            tx.CurrencyCode,
            tx.ExpectedAmountCents,
            intentionId,
            checkoutUrl,
            useSandbox);
    }

    public async Task<Result<PaymobWebhookProcessResult>> ProcessWebhookAsync(
        string rawBodyJson,
        string? queryHmac,
        CancellationToken ct = default)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await ProcessWebhookOnceAsync(rawBodyJson, queryHmac, ct);
            }
            catch (DbUpdateException ex) when (attempt < MaxWebhookAttempts)
            {
                // Two webhooks of one company arrived together. The loser reads the saved state and starts again.
                logger.LogWarning(ex, "Paymob webhook met a concurrent change; attempt {Attempt}", attempt);
                db.ChangeTracker.Clear();
            }
        }
    }

    private async Task<Result<PaymobWebhookProcessResult>> ProcessWebhookOnceAsync(
        string rawBodyJson,
        string? queryHmac,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(rawBodyJson))
        {
            return Error.Validation("EMPTY_WEBHOOK_PAYLOAD", "Webhook payload cannot be empty.");
        }

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(rawBodyJson);
        }
        catch (JsonException)
        {
            return Error.Validation("MALFORMED_WEBHOOK_JSON", "Malformed Paymob webhook JSON.");
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (!root.TryGetProperty("obj", out var obj) || obj.ValueKind != JsonValueKind.Object)
            {
                return Error.Validation("MISSING_WEBHOOK_OBJ", "Paymob webhook payload must contain an 'obj' transaction object.");
            }

            var providedHmac = !string.IsNullOrWhiteSpace(queryHmac)
                ? queryHmac
                : (root.TryGetProperty("hmac", out var bodyHmac) ? bodyHmac.GetString() : null);

            var paymobTxId = obj.TryGetProperty("id", out var idEl) ? idEl.ToString() : string.Empty;
            var amountCents = obj.TryGetProperty("amount_cents", out var amtEl) && amtEl.TryGetInt64(out var parsedAmt) ? parsedAmt : -1L;
            var currency = obj.TryGetProperty("currency", out var curEl) ? (curEl.GetString() ?? string.Empty).Trim().ToUpperInvariant() : string.Empty;
            var success = obj.TryGetProperty("success", out var sucEl) && sucEl.ValueKind == JsonValueKind.True;
            var pending = obj.TryGetProperty("pending", out var pendEl) && pendEl.ValueKind == JsonValueKind.True;
            var merchantRef = ExtractMerchantReference(obj);
            var orderId = obj.TryGetProperty("order", out var ordEl) && ordEl.ValueKind == JsonValueKind.Object && ordEl.TryGetProperty("id", out var ordIdEl)
                ? ordIdEl.ToString()
                : null;

            using var bypass = mutableTenantContext.BeginTemporarySystemBypass();

            // Locate transaction by merchant_order_id (our TransactionId GUID), PaymobOrderId, or PaymobTransactionId
            PaymentTransaction? dbTx = null;
            if (Guid.TryParse(merchantRef, out var txGuid))
            {
                dbTx = await db.PaymentTransactions.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(t => !t.IsDeleted && t.Id == txGuid, ct);
            }

            if (dbTx is null && !string.IsNullOrWhiteSpace(orderId))
            {
                dbTx = await db.PaymentTransactions.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(t => !t.IsDeleted && t.PaymobOrderId == orderId, ct);
            }

            if (dbTx is null && !string.IsNullOrWhiteSpace(paymobTxId))
            {
                dbTx = await db.PaymentTransactions.IgnoreQueryFilters()
                    .FirstOrDefaultAsync(t => !t.IsDeleted && t.PaymobTransactionId == paymobTxId, ct);
            }

            if (dbTx is null)
            {
                logger.LogWarning("Paymob webhook received for unknown transaction ref {MerchantRef} / paymobTx {PaymobTxId}", merchantRef, paymobTxId);
                return BillingErrors.TransactionNotFound;
            }

            // Strict constant-time HMAC-SHA512 verification BEFORE any state transition!
            var hmacSecret = optionsAccessor.Value.ResolveHmacSecret(dbTx.RegionCode);
            if (!PaymobHmacVerifier.VerifyConstantTime(hmacSecret, obj, providedHmac))
            {
                logger.LogWarning("Rejected Paymob webhook with INVALID HMAC for transaction {TxId} (Region={Region})", dbTx.Id, dbTx.RegionCode);
                return BillingErrors.InvalidHmac;
            }

            // Paymob reports a refund on the paid transaction itself, or as a new transaction that points to it.
            var isRefundTransaction = IsTrue(obj, "has_parent_transaction") && (IsTrue(obj, "is_refund") || IsTrue(obj, "is_void"));
            if (isRefundTransaction && (!success || pending))
            {
                return new PaymobWebhookProcessResult(Processed: false, DuplicateIgnored: false, dbTx.Id, pending ? "Pending" : "RefundFailed");
            }

            if (isRefundTransaction || IsTrue(obj, "is_refunded") || IsTrue(obj, "is_voided"))
            {
                return await ProcessRefundAsync(dbTx, obj, isRefundTransaction ? amountCents : null, rawBodyJson, ct);
            }

            // Idempotency guard: a replayed webhook of a settled payment -> 200 OK without a second activation!
            if (dbTx.IsSettled)
            {
                return new PaymobWebhookProcessResult(Processed: false, DuplicateIgnored: true, dbTx.Id, dbTx.Status.ToString());
            }

            if (!string.IsNullOrWhiteSpace(paymobTxId))
            {
                var duplicatePaymobId = await db.PaymentTransactions.AsNoTracking().IgnoreQueryFilters()
                    .AnyAsync(t => t.Id != dbTx.Id && t.PaymobTransactionId == paymobTxId, ct);
                if (duplicatePaymobId)
                {
                    return new PaymobWebhookProcessResult(Processed: false, DuplicateIgnored: true, dbTx.Id, "DuplicatePaymobId");
                }
            }

            if (pending)
            {
                return new PaymobWebhookProcessResult(Processed: false, DuplicateIgnored: false, dbTx.Id, "Pending");
            }

            var now = clock.UtcNow;

            if (!success)
            {
                dbTx.MarkFailed(paymobTxId, "Paymob reported transaction unsuccessful.", rawBodyJson, now);
                db.AddAuditEntry(clock, new AuditEntry(
                    "Billing.PaymobPaymentFailed",
                    nameof(PaymentTransaction),
                    dbTx.Id.ToString(),
                    OverrideTenantId: dbTx.TenantId,
                    OverrideActorType: ActorType.SystemWorker,
                    NewValuesJson: AuditJson.Serialize(new { dbTx.PlanCode, PaymobTxId = paymobTxId })));
                await db.SaveChangesAsync(ct);
                return new PaymobWebhookProcessResult(Processed: true, DuplicateIgnored: false, dbTx.Id, "Failed");
            }

            // Strict Server-Side Amount & Currency Anti-Tampering Verification!
            if (amountCents != dbTx.ExpectedAmountCents
                || !string.Equals(currency, dbTx.CurrencyCode, StringComparison.OrdinalIgnoreCase))
            {
                logger.LogError(
                    "Paymob amount/currency mismatch for Tx {TxId}: expected {ExpectedCents} {ExpectedCur}, webhook {ActualCents} {ActualCur}",
                    dbTx.Id, dbTx.ExpectedAmountCents, dbTx.CurrencyCode, amountCents, currency);

                dbTx.MarkFailed(paymobTxId, $"Amount/currency mismatch: expected {dbTx.ExpectedAmountCents} {dbTx.CurrencyCode}, got {amountCents} {currency}.", rawBodyJson, now);
                db.AddAuditEntry(clock, new AuditEntry(
                    "Billing.PaymobAmountMismatchBlocked",
                    nameof(PaymentTransaction),
                    dbTx.Id.ToString(),
                    OverrideTenantId: dbTx.TenantId,
                    OverrideActorType: ActorType.SystemWorker,
                    OperationResult: AuditOperationResult.Denied,
                    NewValuesJson: AuditJson.Serialize(new
                    {
                        Expected = dbTx.ExpectedAmountCents,
                        ExpectedCurrency = dbTx.CurrencyCode,
                        Actual = amountCents,
                        ActualCurrency = currency
                    })));
                await db.SaveChangesAsync(ct);
                return BillingErrors.AmountOrCurrencyMismatch;
            }

            // Mark succeeded and activate/extend TenantSubscription atomically
            dbTx.MarkSucceeded(paymobTxId, orderId, amountCents, rawBodyJson, now);

            var plan = await db.PricingPlans.AsNoTracking()
                .FirstAsync(p => p.Id == dbTx.PricingPlanId, ct);

            await fulfillment.ApplyAsync(dbTx, plan, now, ct);

            db.AddAuditEntry(clock, new AuditEntry(
                "Billing.PaymobPaymentSucceeded",
                nameof(PaymentTransaction),
                dbTx.Id.ToString(),
                OverrideTenantId: dbTx.TenantId,
                OverrideActorType: ActorType.SystemWorker,
                NewValuesJson: AuditJson.Serialize(new
                {
                    dbTx.PlanCode,
                    dbTx.RegionCode,
                    dbTx.CurrencyCode,
                    PaidAmountCents = amountCents,
                    PaymobTxId = paymobTxId,
                    GrantsPlatformVip = plan.GrantsPlatformVip
                })));

            await db.SaveChangesAsync(ct);

            await fulfillment.DeliverAsync(dbTx.TenantId, ct);

            return new PaymobWebhookProcessResult(Processed: true, DuplicateIgnored: false, dbTx.Id, "Succeeded");
        }
    }

    public async Task<Result<PaymobWebhookProcessResult>> SimulateSandboxSuccessAsync(Guid transactionId, CancellationToken ct = default)
    {
        var options = optionsAccessor.Value;
        if (!IsSandboxAllowed(options))
        {
            return BillingErrors.SandboxDisabled;
        }

        if (tenantContext.TenantId is not { } tenantId)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        var tx = await db.PaymentTransactions.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == transactionId && t.TenantId == tenantId, ct);
        if (tx is null)
        {
            return BillingErrors.TransactionNotFound;
        }

        var syntheticObj = new
        {
            // The end of a version 7 GUID is random. Its start is the clock, the same for every payment of that minute.
            id = BitConverter.ToUInt32(tx.Id.ToByteArray(), 12),
            pending = false,
            amount_cents = tx.ExpectedAmountCents,
            success = true,
            is_auth = false,
            is_capture = false,
            is_standalone_payment = true,
            is_voided = false,
            is_refunded = false,
            is_3d_secure = true,
            integration_id = 100001,
            has_parent_transaction = false,
            order = new { id = tx.PaymobOrderId ?? $"ord_{tx.Id:N}", merchant_order_id = tx.Id.ToString("D") },
            created_at = clock.UtcNow.ToString("O"),
            currency = tx.CurrencyCode,
            error_occured = false,
            owner = 1,
            source_data = new { pan = "4242", sub_type = "Visa", type = "card" }
        };

        var payloadJson = JsonSerializer.Serialize(new { type = "TRANSACTION", obj = syntheticObj });
        using var parsed = JsonDocument.Parse(payloadJson);
        var secret = options.ResolveHmacSecret(tx.RegionCode);
        var hmac = PaymobHmacVerifier.ComputeHmacSha512Hex(secret, PaymobHmacVerifier.BuildConcatenatedPayload(parsed.RootElement.GetProperty("obj")));

        return await ProcessWebhookAsync(payloadJson, hmac, ct);
    }

    public async Task<Result<TenantSubscriptionDto?>> GetMySubscriptionAsync(CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        var sub = await db.TenantSubscriptions.AsNoTracking()
            .Where(s => s.TenantId == tenantId)
            .Select(s => new
            {
                s.Id,
                s.PricingPlanId,
                s.PlanCode,
                s.RegionCode,
                s.CurrencyCode,
                s.LockedActualAmount,
                s.Status,
                s.CurrentPeriodStartUtc,
                s.CurrentPeriodEndUtc,
                s.AutoRenew,
                s.GrantsPlatformVip
            })
            .FirstOrDefaultAsync(ct);

        if (sub is null)
        {
            return Result<TenantSubscriptionDto?>.Success(null);
        }

        var now = clock.UtcNow;
        var isActive = sub.Status == SubscriptionStatus.Active && sub.CurrentPeriodEndUtc > now;
        var extraSeats = await entitlements.CountExtraSeatsAsync(tenantId, now, ct);
        var extraAiMessages = await db.TenantAiUsages.AsNoTracking()
            .Where(u => u.TenantId == tenantId)
            .Select(u => u.PurchasedBalance)
            .FirstOrDefaultAsync(ct);

        return Result<TenantSubscriptionDto?>.Success(new TenantSubscriptionDto(
            sub.Id, sub.PlanCode, sub.RegionCode, sub.CurrencyCode, sub.LockedActualAmount,
            isActive ? SubscriptionStatus.Active : SubscriptionStatus.Expired,
            sub.CurrentPeriodStartUtc, sub.CurrentPeriodEndUtc, sub.AutoRenew,
            extraSeats, extraAiMessages, isActive && sub.GrantsPlatformVip));
    }

    public async Task<Result<PagedResult<PaymentTransactionDto>>> ListMyTransactionsAsync(
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.PaymentTransactions.AsNoTracking().Where(t => t.TenantId == tenantId);
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(t => t.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(TransactionProjection)
            .ToListAsync(ct);

        return new PagedResult<PaymentTransactionDto>(items, total, page, pageSize);
    }

    public async Task<Result<PaymentTransactionDto>> GetMyTransactionByIdAsync(Guid transactionId, CancellationToken ct = default)
    {
        if (tenantContext.TenantId is not { } tenantId)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        var item = await db.PaymentTransactions.AsNoTracking()
            .Where(t => t.TenantId == tenantId && t.Id == transactionId)
            .Select(TransactionProjection)
            .FirstOrDefaultAsync(ct);

        return item is null ? BillingErrors.TransactionNotFound : item;
    }

    /// <summary>The sandbox activates plans without money, so production never allows it.</summary>
    private bool IsSandboxAllowed(PaymobOptions options) => options.UseSandbox && !environment.IsProduction();

    private async Task<Result<PaymobWebhookProcessResult>> ProcessRefundAsync(
        PaymentTransaction payment,
        JsonElement obj,
        long? refundTransactionCents,
        string rawBodyJson,
        CancellationToken ct)
    {
        if (payment.Status != PaymentTransactionStatus.Succeeded)
        {
            return new PaymobWebhookProcessResult(Processed: false, DuplicateIgnored: true, payment.Id, payment.Status.ToString());
        }

        var refundedCents = refundTransactionCents
            ?? (obj.TryGetProperty("refunded_amount_cents", out var refundedEl) && refundedEl.TryGetInt64(out var cents)
                ? cents
                : payment.ExpectedAmountCents);
        var isPartial = !IsTrue(obj, "is_voided") && refundedCents > 0 && refundedCents < payment.ExpectedAmountCents;
        var now = clock.UtcNow;

        if (!isPartial)
        {
            var plan = await db.PricingPlans.AsNoTracking().FirstAsync(p => p.Id == payment.PricingPlanId, ct);
            payment.MarkRefunded("Refunded through Paymob.", rawBodyJson, now);
            await fulfillment.ReverseAsync(payment, plan, now, ct);
        }

        db.AddAuditEntry(clock, new AuditEntry(
            isPartial ? "Billing.PaymobPartialRefund" : "Billing.PaymobPaymentRefunded",
            nameof(PaymentTransaction),
            payment.Id.ToString(),
            OverrideTenantId: payment.TenantId,
            OverrideActorType: ActorType.SystemWorker,
            NewValuesJson: AuditJson.Serialize(new { payment.PlanCode, RefundedCents = refundedCents })));
        await db.SaveChangesAsync(ct);

        if (!isPartial)
        {
            await fulfillment.DeliverAsync(payment.TenantId, ct);
        }

        return new PaymobWebhookProcessResult(Processed: true, DuplicateIgnored: false, payment.Id, isPartial ? "PartiallyRefunded" : "Refunded");
    }

    private static bool IsTrue(JsonElement obj, string property)
        => obj.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.True;

    private async Task<Result<(string IntentionId, string? OrderId, string CheckoutUrl)>> CallPaymobIntentionApiAsync(
        PaymentTransaction tx,
        PricingPlan plan,
        PaymobRegionSettings cfg,
        PaymobOptions options,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(cfg.SecretKey) || string.IsNullOrWhiteSpace(cfg.PublicKey))
        {
            return Error.Failure("PAYMOB_NOT_CONFIGURED", $"Paymob credentials are not configured for region '{tx.RegionCode}'.");
        }

        var client = httpClientFactory.CreateClient(HttpClientName);
        var endpoint = $"{cfg.ApiBaseUrl.TrimEnd('/')}/v1/intention/";
        var redirectBase = options.CheckoutRedirectBaseUrl.TrimEnd('/');
        var company = await companies.GetAsync(tx.TenantId, ct);
        if (company is null)
        {
            return BillingErrors.CompanyAuthRequired;
        }

        var payload = new
        {
            amount = tx.ExpectedAmountCents,
            currency = tx.CurrencyCode,
            payment_methods = cfg.PaymentMethodIntegrationIds,
            special_reference = tx.Id.ToString("D"),
            redirection_url = $"{redirectBase}/billing/success?tx={tx.Id:D}",
            items = new[]
            {
                new
                {
                    name = plan.NameEn,
                    amount = tx.ExpectedAmountCents / tx.Quantity,
                    description = plan.DescriptionEn,
                    quantity = tx.Quantity
                }
            },
            billing_data = new
            {
                apartment = "NA",
                first_name = company.ContactPersonName,
                last_name = company.Name,
                street = company.Address,
                building = "NA",
                phone_number = company.PhoneNumber,
                city = "NA",
                country = company.CountryCode,
                email = company.OfficialEmail,
                floor = "NA",
                state = "NA"
            }
        };

        using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
        req.Headers.Authorization = new AuthenticationHeaderValue("Token", cfg.SecretKey);
        req.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

        try
        {
            using var resp = await client.SendAsync(req, ct);
            var jsonBody = await resp.Content.ReadAsStringAsync(ct);
            if (!resp.IsSuccessStatusCode)
            {
                logger.LogError("Paymob Intention API returned HTTP {Status}: {Body}", (int)resp.StatusCode, jsonBody);
                return Error.Failure("PAYMOB_GATEWAY_ERROR", $"Paymob checkout creation failed with HTTP {(int)resp.StatusCode}.");
            }

            using var parsed = JsonDocument.Parse(jsonBody);
            var root = parsed.RootElement;
            var intentionId = root.TryGetProperty("id", out var idEl) ? idEl.GetString() ?? tx.Id.ToString("N") : tx.Id.ToString("N");
            var clientSecret = root.TryGetProperty("client_secret", out var csEl) ? csEl.GetString() : null;
            var orderId = root.TryGetProperty("intention_order_id", out var ordEl) ? ordEl.ToString() : null;

            if (string.IsNullOrWhiteSpace(clientSecret))
            {
                return Error.Failure("PAYMOB_MISSING_CLIENT_SECRET", "Paymob Intention API did not return a client_secret.");
            }

            var checkoutUrl = $"{cfg.ApiBaseUrl.TrimEnd('/')}/unifiedcheckout/?publicKey={Uri.EscapeDataString(cfg.PublicKey)}&clientSecret={Uri.EscapeDataString(clientSecret)}";
            return (intentionId, orderId, checkoutUrl);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Paymob Intention API network error for Tx {TxId}", tx.Id);
            return Error.Failure("PAYMOB_NETWORK_ERROR", "Unable to reach Paymob gateway. Please retry shortly.");
        }
    }

    private static string? ExtractMerchantReference(JsonElement obj)
    {
        if (obj.TryGetProperty("order", out var ord) && ord.ValueKind == JsonValueKind.Object)
        {
            if (ord.TryGetProperty("merchant_order_id", out var mId) && mId.ValueKind == JsonValueKind.String)
            {
                return mId.GetString();
            }
        }

        if (obj.TryGetProperty("special_reference", out var sr) && sr.ValueKind == JsonValueKind.String)
        {
            return sr.GetString();
        }

        return null;
    }
}
