using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Options;
using Platform.Modules.Identity.Domain;
using Platform.Modules.Identity.Security;
using Platform.Shared.Abstractions;
using Shouldly;

namespace Platform.UnitTests;

public sealed class IdentityDomainAndCryptoTests
{
    [Fact]
    public void PasswordHasher_ShouldUseUniqueSaltsAndVerifyConstantTime()
    {
        var hasher = new PasswordHashingService();
        var hash1 = hasher.HashPassword("Str0ng!Pass#2026");
        var hash2 = hasher.HashPassword("Str0ng!Pass#2026");

        hash1.ShouldNotBe(hash2);
        hash1.ShouldStartWith("v1$pbkdf2-sha512$210000$");
        hasher.VerifyPassword("Str0ng!Pass#2026", hash1).ShouldBeTrue();
        hasher.VerifyPassword("Wrong!Pass#2026", hash1).ShouldBeFalse();
        hasher.VerifyPassword("Str0ng!Pass#2026", "corrupted-hash").ShouldBeFalse();
    }

    [Fact]
    public void TotpMfaService_ShouldGenerateValidCodeAndRespectDriftAndRejectInvalid()
    {
        var dp = DataProtectionProvider.Create("UnitTestApp");
        var totp = new TotpMfaService(dp);
        var now = new DateTime(2026, 12, 19, 10, 0, 15, DateTimeKind.Utc);

        var secret = totp.GenerateBase32Secret();
        var protectedSecret = totp.ProtectSecret(secret);
        totp.UnprotectSecret(protectedSecret).ShouldBe(secret);

        var uri = totp.BuildProvisioningUri("RealEstateB2B", "owner@company.eg", secret);
        uri.ShouldStartWith("otpauth://totp/RealEstateB2B:");
        uri.ShouldContain($"secret={secret}");

        var codeNow = totp.ComputeCode(secret, now);
        codeNow.Length.ShouldBe(6);
        totp.VerifyCode(secret, codeNow, now).ShouldBeTrue();
        totp.VerifyCode(secret, codeNow, now.AddSeconds(30)).ShouldBeTrue(); // ±1 step drift
        totp.VerifyCode(secret, codeNow, now.AddMinutes(5)).ShouldBeFalse(); // Outside window
        totp.VerifyCode(secret, "000000", now).ShouldBeFalse();
    }

    [Fact]
    public void Company_DomainInvariants_ShouldEnforceCompaniesOnlyAndVipBrokerageOnly()
    {
        Should.Throw<InvalidOperationException>(() =>
            Company.Register("Solo", "Solo", CompanyType.Platform, "EG", "CR-1", "TC-1", null, "a@b.com", "010", "Cairo", "Ali"));

        var developer = Company.Register("Palm Dev", "Palm Dev SAE", CompanyType.Developer, "EG", "CR-100", "TC-100", null, "dev@palm.eg", "0100", "New Cairo", "Khaled");
        developer.Status.ShouldBe(CompanyStatus.Pending);
        developer.IsPlatformVip.ShouldBeFalse();

        // Developer cannot receive Platform VIP badge (Brokerage-only feature!)
        Should.Throw<InvalidOperationException>(() => developer.SetPlatformVip(true));

        // Rejection requires mandatory reason
        Should.Throw<ArgumentException>(() => developer.Reject("   ", true, Guid.CreateVersion7(), DateTime.UtcNow));

        var adminId = Guid.CreateVersion7();
        developer.Reject("Commercial register scan is blurry.", allowResubmission: true, adminId, DateTime.UtcNow);
        developer.Status.ShouldBe(CompanyStatus.Rejected);

        developer.Resubmit("Palm Dev", "Palm Dev SAE", "CR-100", "TC-100", null, "0100", "New Cairo", "Khaled", null);
        developer.Status.ShouldBe(CompanyStatus.Pending);

        developer.Approve(adminId, DateTime.UtcNow);
        developer.Status.ShouldBe(CompanyStatus.Approved);

        Should.Throw<ArgumentException>(() => developer.Suspend("", adminId, DateTime.UtcNow));
        developer.Suspend("Compliance investigation", adminId, DateTime.UtcNow);
        developer.Status.ShouldBe(CompanyStatus.Suspended);

        developer.Reactivate(adminId, DateTime.UtcNow);
        developer.Status.ShouldBe(CompanyStatus.Approved);

        var brokerage = Company.Register("Prime Brokers", "Prime Brokers LLC", CompanyType.Brokerage, "EG", "CR-200", "TC-200", "GOEIC-99", "info@prime.eg", "0111", "Zayed", "Sherif");
        brokerage.SetPlatformVip(true);
        brokerage.IsPlatformVip.ShouldBeTrue();
    }

    [Fact]
    public void User_LockoutAndSecurityStamp_ShouldBehaveDeterministically()
    {
        var user = User.CreateCompanyOwner(Guid.CreateVersion7(), "owner@dev.eg", "Owner", null, "hashed");
        var t0 = new DateTime(2026, 12, 19, 12, 0, 0, DateTimeKind.Utc);
        var originalStamp = user.SecurityStamp;

        for (var i = 1; i <= 4; i++)
        {
            user.RecordFailedLogin(t0, maxAttempts: 5, lockoutMinutes: 15).ShouldBeFalse();
            user.IsLockedOut(t0).ShouldBeFalse();
        }

        // 5th consecutive failure locks the account for 15 minutes
        user.RecordFailedLogin(t0, maxAttempts: 5, lockoutMinutes: 15).ShouldBeTrue();
        user.IsLockedOut(t0.AddMinutes(5)).ShouldBeTrue();
        user.IsLockedOut(t0.AddMinutes(16)).ShouldBeFalse();

        user.ChangePassword("new-hashed");
        user.SecurityStamp.ShouldNotBe(originalStamp);
        user.FailedLoginCount.ShouldBe(0);
    }

    [Fact]
    public void PresignedStorageService_ShouldEnforceTenantPrefixAndDetectTampering()
    {
        var options = Options.Create(new AuthOptions
        {
            SigningKey = "TestStorageSigningKey_AtLeast32CharactersLong_2026!!",
            StorageEndpoint = "https://storage.local",
            StorageBucket = "real-estate-private",
            PresignedUrlMinutes = 10
        });
        var service = new PresignedStorageService(options);
        var companyId = Guid.CreateVersion7();
        var now = new DateTime(2026, 12, 19, 12, 0, 0, DateTimeKind.Utc);

        var upload = service.CreateVerificationUploadUrl(companyId, "GOEIC_REGISTRY_CERT", "goeic.pdf", "application/pdf", now);
        upload.StorageKey.ShouldStartWith($"tenants/{companyId:N}/verification/GOEIC_REGISTRY_CERT_");
        upload.StorageKey.ShouldEndWith(".pdf");

        var uri = new Uri(upload.Url);
        var query = System.Web.HttpUtility.ParseQueryString(uri.Query);
        var exp = long.Parse(query["exp"]!);
        var sig = query["sig"]!;

        service.VerifySignature("PUT", upload.StorageKey, exp, sig).ShouldBeTrue();
        service.VerifySignature("GET", upload.StorageKey, exp, sig).ShouldBeFalse(); // Method tampered
        service.VerifySignature("PUT", upload.StorageKey + "x", exp, sig).ShouldBeFalse(); // Path tampered
        service.VerifySignature("PUT", upload.StorageKey, exp + 60, sig).ShouldBeFalse(); // Expiry tampered
    }
}
