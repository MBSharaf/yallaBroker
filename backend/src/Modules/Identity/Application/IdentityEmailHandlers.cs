using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Email;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Shared.Contracts;

namespace Platform.Modules.Identity.Application;

public sealed class EmailVerificationEmailHandler(
    IEmailSender email,
    ISecretProtector protector,
    WebAppLinks links) : IOutboxEventHandler
{
    public string EventType => "identity.auth.email_verification_requested";

    public Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<EmailVerificationRequestedDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        return email.SendAsync(
            BilingualEmail.Build(
                payload.Email,
                "تأكيد بريدك الإلكتروني · Confirm your email",
                new EmailSection("أكّد بريدك الإلكتروني", "اضغط الزر لتأكيد أن هذا بريدك. الرابط صالح لمدة 24 ساعة.", "تأكيد البريد"),
                new EmailSection("Confirm your email", "Press the button to confirm this is your address. The link works for 24 hours.", "Confirm email"),
                links.WithToken("verify-email", protector.Unprotect(payload.ProtectedToken))),
            cancellationToken);
    }
}

public sealed class PasswordResetEmailHandler(
    IEmailSender email,
    ISecretProtector protector,
    WebAppLinks links) : IOutboxEventHandler
{
    public string EventType => "identity.auth.password_reset_requested";

    public Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<PasswordResetRequestedDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        return email.SendAsync(
            BilingualEmail.Build(
                payload.Email,
                "إعادة تعيين كلمة المرور · Reset your password",
                new EmailSection("إعادة تعيين كلمة المرور", "اضغط الزر لاختيار كلمة مرور جديدة. الرابط صالح لمدة 30 دقيقة. إذا لم تطلب ذلك، تجاهل هذه الرسالة.", "اختيار كلمة مرور جديدة"),
                new EmailSection("Reset your password", "Press the button to choose a new password. The link works for 30 minutes. If you did not ask for this, ignore this email.", "Choose a new password"),
                links.WithToken("reset-password", protector.Unprotect(payload.ProtectedToken))),
            cancellationToken);
    }
}

public sealed class CompanyStatusEmailHandler(
    IdentityDbContext db,
    IEmailSender email,
    WebAppLinks links) : IOutboxEventHandler
{
    public string EventType => "identity.company.status_changed";

    public async Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<CompanyStatusChangedDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        if (Describe(payload) is not { } content)
        {
            return;
        }

        var ownerEmail = await db.Users
            .AsNoTracking()
            .Where(u => u.CompanyId == payload.CompanyId && u.IsCompanyOwner && u.Status == UserStatus.Active)
            .OrderBy(u => u.CreatedAtUtc)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);
        if (ownerEmail is null)
        {
            return;
        }

        await email.SendAsync(
            BilingualEmail.Build(ownerEmail, content.Subject, content.Arabic, content.English, links.To("sign-in")),
            cancellationToken);
    }

    private static (string Subject, EmailSection Arabic, EmailSection English)? Describe(CompanyStatusChangedDomainEvent e) => e.NewStatus switch
    {
        CompanyStatus.Approved => (
            "تم تفعيل شركتك · Your company is active",
            new("تم تفعيل شركتك", $"اكتملت مراجعة {e.CompanyName}. يمكنك الآن استخدام المنصة ودعوة فريقك.", "تسجيل الدخول"),
            new("Your company is active", $"We finished reviewing {e.CompanyName}. You can now use the platform and invite your team.", "Sign in")),
        CompanyStatus.Rejected => (
            "طلبك يحتاج إلى مراجعة · Your application was not approved",
            new("لم تتم الموافقة على طلبك", $"السبب: {e.Reason}{(e.AllowResubmission ? " يمكنك تعديل البيانات وإعادة التقديم." : string.Empty)}", "عرض الطلب"),
            new("Your application was not approved", $"Reason: {e.Reason}{(e.AllowResubmission ? " You can correct it and apply again." : string.Empty)}", "View application")),
        CompanyStatus.Suspended => (
            "تم إيقاف حساب شركتك · Your company is suspended",
            new("تم إيقاف حساب شركتك مؤقتًا", $"السبب: {e.Reason}"),
            new("Your company is suspended", $"Reason: {e.Reason}")),
        _ => null
    };
}
