using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Persistence;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Validation;

namespace Platform.Modules.Identity.Application;

/// <summary>
/// Creates the first Super Admin from deployment settings. Does nothing once any platform user
/// exists, so leaving the settings in place can never add a second admin or reset a password.
/// </summary>
public sealed class FirstPlatformAdmin(
    IdentityDbContext db,
    IPasswordHashingService passwordHasher,
    IDateTimeProvider clock)
{
    public async Task<bool> EnsureAsync(string email, string password, CancellationToken cancellationToken = default)
    {
        if (await db.Users.AsNoTracking().AnyAsync(u => u.IsPlatformUser, cancellationToken))
        {
            return false;
        }

        var credentials = new Credentials(email, password);
        await new CredentialsValidator().ValidateAndThrowAsync(credentials, cancellationToken);

        var admin = User.CreatePlatformAdmin(email, "Super Admin", "Super Admin", passwordHasher.HashPassword(password));
        db.Users.Add(admin);
        db.AddAuditEntry(
            clock,
            new AuditEntry("PLATFORM_FIRST_ADMIN_CREATED", "User", admin.Id.ToString(), null, null, AuditOperationResult.Success, null, null, ActorType.SystemWorker),
            admin.Id);
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private sealed record Credentials(string Email, string Password);

    private sealed class CredentialsValidator : AbstractValidator<Credentials>
    {
        public CredentialsValidator()
        {
            RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
            RuleFor(x => x.Password).StrongPassword();
        }
    }
}
