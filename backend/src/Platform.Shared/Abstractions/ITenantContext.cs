namespace Platform.Shared.Abstractions;

public enum CompanyType : byte
{
    Platform = 0,
    Developer = 1,
    Brokerage = 2
}

public enum ActorType : byte
{
    Anonymous = 0,
    CompanyEmployee = 1,
    PlatformAdmin = 2,
    SystemWorker = 3,
    AiAgent = 4
}

public interface ITenantContext
{
    Guid? TenantId { get; }
    CompanyType CompanyType { get; }
    bool IsPlatformVip { get; }
    bool IsSystemBypass { get; }
    Guid? UserId { get; }
    ActorType ActorType { get; }
    string CorrelationId { get; }
    bool IsAuthenticated { get; }
}

public static class TenantContextExtensions
{
    /// <summary>The caller's company and user. False for anyone who does not act for a developer or a brokerage.</summary>
    public static bool TryGetCompanyCaller(
        this ITenantContext caller,
        out Guid tenantId,
        out Guid userId,
        out CompanyType companyType)
    {
        if (caller.TenantId is { } tid && caller.UserId is { } uid
            && caller.CompanyType is CompanyType.Developer or CompanyType.Brokerage)
        {
            tenantId = tid;
            userId = uid;
            companyType = caller.CompanyType;
            return true;
        }

        tenantId = Guid.Empty;
        userId = Guid.Empty;
        companyType = CompanyType.Platform;
        return false;
    }
}

public sealed class TenantContext : ITenantContext
{
    public Guid? TenantId { get; private set; }
    public CompanyType CompanyType { get; private set; } = CompanyType.Platform;
    public bool IsPlatformVip { get; private set; }
    public bool IsSystemBypass { get; private set; }
    public Guid? UserId { get; private set; }
    public ActorType ActorType { get; private set; } = ActorType.Anonymous;
    public string CorrelationId { get; private set; } = Guid.CreateVersion7().ToString();
    public bool IsAuthenticated => UserId.HasValue && ActorType != ActorType.Anonymous;

    public void SetCorrelationId(string correlationId)
    {
        if (!string.IsNullOrWhiteSpace(correlationId))
        {
            CorrelationId = correlationId.Trim();
        }
    }

    public void SetAuthenticatedContext(
        Guid? tenantId,
        CompanyType companyType,
        bool isPlatformVip,
        Guid userId,
        ActorType actorType)
    {
        if (actorType == ActorType.CompanyEmployee && !tenantId.HasValue)
        {
            throw new InvalidOperationException("CompanyEmployee must always have a verified TenantId.");
        }

        if (actorType == ActorType.PlatformAdmin && tenantId.HasValue)
        {
            throw new InvalidOperationException("PlatformAdmin context must not carry a company TenantId.");
        }

        TenantId = tenantId;
        CompanyType = companyType;
        IsPlatformVip = companyType == CompanyType.Brokerage && isPlatformVip;
        UserId = userId;
        ActorType = actorType;
        IsSystemBypass = false;
    }

    public void SetSystemWorkerContext(string? correlationId = null)
    {
        TenantId = null;
        CompanyType = CompanyType.Platform;
        IsPlatformVip = false;
        UserId = null;
        ActorType = ActorType.SystemWorker;
        IsSystemBypass = true;
        if (!string.IsNullOrWhiteSpace(correlationId))
        {
            CorrelationId = correlationId;
        }
    }

    public void ResetToAnonymous()
    {
        TenantId = null;
        CompanyType = CompanyType.Platform;
        IsPlatformVip = false;
        UserId = null;
        ActorType = ActorType.Anonymous;
        IsSystemBypass = false;
    }

    public IDisposable BeginTemporarySystemBypass()
    {
        var previous = IsSystemBypass;
        IsSystemBypass = true;
        return new BypassRestoreScope(this, previous);
    }

    /// <summary>
    /// Temporarily evaluates read queries strictly as a verified Brokerage tenant WITHOUT SystemBypass
    /// so both LINQ and SQL Server RLS (Dual VIP / SummaryOnly) execute identically to the broker user.
    /// Used by the Authorized AI Live Inventory Gateway after verifying AgentKeyId + Conversation ownership.
    /// </summary>
    public IDisposable BeginVerifiedBrokerageEvaluationScope(Guid brokerageTenantId, bool isPlatformVip, Guid brokerUserId)
    {
        var snapshot = (TenantId, CompanyType, IsPlatformVip, UserId, ActorType, IsSystemBypass);
        TenantId = brokerageTenantId;
        CompanyType = CompanyType.Brokerage;
        IsPlatformVip = isPlatformVip;
        UserId = brokerUserId;
        ActorType = ActorType.AiAgent;
        IsSystemBypass = false;
        return new ContextRestoreScope(this, snapshot);
    }

    private sealed class BypassRestoreScope(TenantContext context, bool previous) : IDisposable
    {
        public void Dispose() => context.IsSystemBypass = previous;
    }

    private sealed class ContextRestoreScope(
        TenantContext context,
        (Guid? TenantId, CompanyType CompanyType, bool IsPlatformVip, Guid? UserId, ActorType ActorType, bool IsSystemBypass) prev) : IDisposable
    {
        public void Dispose()
        {
            context.TenantId = prev.TenantId;
            context.CompanyType = prev.CompanyType;
            context.IsPlatformVip = prev.IsPlatformVip;
            context.UserId = prev.UserId;
            context.ActorType = prev.ActorType;
            context.IsSystemBypass = prev.IsSystemBypass;
        }
    }
}
