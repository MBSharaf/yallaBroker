using System.Text.Json;
using Platform.Infrastructure.Email;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Contracts;

namespace Platform.Modules.Teams.Application;

public sealed class InvitationEmailHandler(
    IEmailSender email,
    ISecretProtector protector,
    WebAppLinks links) : IOutboxEventHandler
{
    public string EventType => "teams.employee.invited";

    public Task HandleAsync(string payloadJson, CancellationToken cancellationToken = default)
    {
        var payload = JsonSerializer.Deserialize<EmployeeInvitedDomainEvent>(payloadJson, JsonSerializerOptions.Web)!;
        return email.SendAsync(
            BilingualEmail.Build(
                payload.Email,
                "دعوة للانضمام إلى فريقك · You are invited to your team",
                new EmailSection($"مرحبًا {payload.FullName}", "دعتك شركتك للانضمام إلى فريقها على يلا بروكر. الدعوة صالحة لمدة 7 أيام.", "قبول الدعوة"),
                new EmailSection($"Hello {payload.FullName}", "Your company invited you to its team on YallaBroker. The invitation works for 7 days.", "Accept invitation"),
                links.WithToken("accept-invitation", protector.Unprotect(payload.ProtectedToken))),
            cancellationToken);
    }
}
