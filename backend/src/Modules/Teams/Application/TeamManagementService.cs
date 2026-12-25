using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Infrastructure.Persistence.Entities;
using Platform.Modules.Teams.Domain;
using Platform.Modules.Teams.Persistence;
using Platform.Shared.Abstractions;
using Platform.Shared.Auditing;
using Platform.Shared.Contracts;
using Platform.Shared.Primitives;
using Platform.Shared.Security;

namespace Platform.Modules.Teams.Application;

public interface ITeamManagementService
{
    Task<Result<IReadOnlyList<TeamGroupDto>>> ListTeamsAsync(CancellationToken cancellationToken = default);
    Task<Result<TeamGroupDto>> CreateTeamAsync(CreateTeamGroupRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<TeamGroupDto>> UpdateTeamAsync(Guid teamId, UpdateTeamGroupRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> DeleteTeamAsync(Guid teamId, string? ipAddress, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<InvitationDto>>> ListInvitationsAsync(InvitationStatus? status, CancellationToken cancellationToken = default);
    Task<Result<InvitationCreatedResult>> SendInvitationAsync(SendInvitationRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<InvitationCreatedResult>> ResendInvitationAsync(Guid invitationId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> CancelInvitationAsync(Guid invitationId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<AcceptInvitationResponse>> AcceptInvitationAsync(AcceptInvitationRequest request, string? ipAddress, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<MemberListItemDto>>> ListMembersAsync(MembershipStatus? status, Guid? roleId, Guid? teamId, string? search, CancellationToken cancellationToken = default);
    Task<Result<MemberDetailDto>> GetMemberDetailAsync(Guid membershipId, CancellationToken cancellationToken = default);
    Task<Result<MemberDetailDto>> UpdateMemberAsync(Guid membershipId, UpdateMemberRequest request, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> DeactivateMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> ReactivateMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result> DeleteMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<EmployeeActivityDto>>> GetMemberActivityAsync(Guid membershipId, int limit, CancellationToken cancellationToken = default);
}

public sealed class TeamManagementService(
    TeamsDbContext db,
    TenantContext tenantContext,
    IPermissionEvaluator permissionEvaluator,
    IUserAccountBridge userAccountBridge,
    ICompanyEntitlementReader entitlements,
    ISecretProtector secretProtector,
    IDateTimeProvider clock) : ITeamManagementService
{
    private const int InvitationValidityDays = 7;
    private const int MaxTeamsListSize = 200;
    private const int MaxListSize = 500;

    public async Task<Result<IReadOnlyList<TeamGroupDto>>> ListTeamsAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var teams = await db.Teams
            .AsNoTracking()
            .Where(t => t.TenantId == tenantId)
            .OrderBy(t => t.Name)
            .Take(MaxTeamsListSize)
            .Select(t => new TeamGroupDto(
                t.Id,
                t.Name,
                t.Description,
                t.LeaderMembershipId,
                db.CompanyMemberships.Count(m => m.TenantId == tenantId && m.TeamId == t.Id && m.Status == MembershipStatus.Active),
                t.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<TeamGroupDto>>.Success(teams);
    }

    public async Task<Result<TeamGroupDto>> CreateTeamAsync(CreateTeamGroupRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var trimmed = request.Name.Trim();
        var exists = await db.Teams.AsNoTracking().AnyAsync(t => t.TenantId == tenantId && t.Name == trimmed, cancellationToken);
        if (exists)
        {
            return Result<TeamGroupDto>.Failure(Error.Conflict("DUPLICATE_TEAM_NAME", "A team with this name already exists in your company."));
        }

        if (!await IsValidLeaderAsync(tenantId, request.LeaderMembershipId, cancellationToken))
        {
            return Result<TeamGroupDto>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Selected team leader not found."));
        }

        var team = TeamGroup.Create(tenantId, trimmed, request.Description, request.LeaderMembershipId);
        db.Teams.Add(team);
        db.AddAuditEntry(clock, new AuditEntry("TEAM_GROUP_CREATED", "TeamGroup", team.Id.ToString(), null, AuditJson.Serialize(new { name = team.Name }), AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);

        return Result<TeamGroupDto>.Success(new TeamGroupDto(team.Id, team.Name, team.Description, team.LeaderMembershipId, 0, team.CreatedAtUtc));
    }

    public async Task<Result<TeamGroupDto>> UpdateTeamAsync(Guid teamId, UpdateTeamGroupRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var team = await db.Teams.FirstOrDefaultAsync(t => t.Id == teamId && t.TenantId == tenantId, cancellationToken);
        if (team is null)
        {
            return Result<TeamGroupDto>.Failure(Error.NotFound("TEAM_NOT_FOUND", "Team not found."));
        }

        var trimmed = request.Name.Trim();
        if (await db.Teams.AsNoTracking().AnyAsync(t => t.TenantId == tenantId && t.Name == trimmed && t.Id != team.Id, cancellationToken))
        {
            return Result<TeamGroupDto>.Failure(Error.Conflict("DUPLICATE_TEAM_NAME", "A team with this name already exists in your company."));
        }

        if (!await IsValidLeaderAsync(tenantId, request.LeaderMembershipId, cancellationToken))
        {
            return Result<TeamGroupDto>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Selected team leader not found."));
        }

        team.Update(request.Name, request.Description, request.LeaderMembershipId);
        db.AddAuditEntry(clock, new AuditEntry("TEAM_GROUP_UPDATED", "TeamGroup", team.Id.ToString(), null, AuditJson.Serialize(new { name = team.Name }), AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);

        var membersCount = await db.CompanyMemberships.AsNoTracking().CountAsync(m => m.TenantId == tenantId && m.TeamId == team.Id && m.Status == MembershipStatus.Active, cancellationToken);
        return Result<TeamGroupDto>.Success(new TeamGroupDto(team.Id, team.Name, team.Description, team.LeaderMembershipId, membersCount, team.CreatedAtUtc));
    }

    public async Task<Result> DeleteTeamAsync(Guid teamId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var team = await db.Teams.FirstOrDefaultAsync(t => t.Id == teamId && t.TenantId == tenantId, cancellationToken);
        if (team is null)
        {
            return Result.Failure(Error.NotFound("TEAM_NOT_FOUND", "Team not found."));
        }

        var assignedMembers = await db.CompanyMemberships.Where(m => m.TenantId == tenantId && m.TeamId == team.Id).ToListAsync(cancellationToken);
        foreach (var member in assignedMembers)
        {
            member.UpdateDetails(member.FullName, member.PhoneNumber, member.JobTitle, teamId: null, member.DataScope);
        }

        db.Teams.Remove(team);
        db.AddAuditEntry(clock, new AuditEntry("TEAM_GROUP_DELETED", "TeamGroup", team.Id.ToString(), AuditJson.Serialize(new { name = team.Name }), null, AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<InvitationDto>>> ListInvitationsAsync(InvitationStatus? status, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var query = db.Invitations.AsNoTracking().Where(i => i.TenantId == tenantId);
        if (status.HasValue)
        {
            query = query.Where(i => i.Status == status.Value);
        }

        var items = await query
            .OrderByDescending(i => i.CreatedAtUtc)
            .Take(MaxListSize)
            .Select(i => new InvitationDto(
                i.Id,
                i.Email,
                i.FullName,
                i.JobTitle,
                i.RoleId,
                i.Role != null ? i.Role.Name : string.Empty,
                i.TeamId,
                i.DataScope,
                i.Status,
                i.ExpiresAtUtc,
                i.ResentCount,
                i.CreatedAtUtc,
                i.AcceptedAtUtc))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<InvitationDto>>.Success(items);
    }

    public async Task<Result<InvitationCreatedResult>> SendInvitationAsync(SendInvitationRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var utcNow = clock.UtcNow;

        var targetRole = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.Id == request.RoleId && r.TenantId == tenantId, cancellationToken);

        if (targetRole is null)
        {
            return Result<InvitationCreatedResult>.Failure(Error.NotFound("ROLE_NOT_FOUND", "Selected role does not exist in your company."));
        }

        // BR-04 Anti-Privilege Escalation: actor cannot invite someone with permissions actor doesn't hold!
        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, cancellationToken);
        if (actorEffective is null ||
            (targetRole.IsOwnerRole && !actorEffective.IsCompanyOwner) ||
            request.DataScope > actorEffective.DataScope ||
            targetRole.RolePermissions.Any(rp => !actorEffective.Has(rp.PermissionKey)))
        {
            db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "Invitation", targetRole.Id.ToString(), null, AuditJson.Serialize(new { targetRole = targetRole.Name }), AuditOperationResult.Denied, ipAddress, tenantId));
            await db.SaveChangesAsync(cancellationToken);
            return Result<InvitationCreatedResult>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", "You cannot invite an employee with a role containing permissions higher than your own."));
        }

        if (request.TeamId.HasValue)
        {
            var teamExists = await db.Teams.AsNoTracking().AnyAsync(t => t.Id == request.TeamId.Value && t.TenantId == tenantId, cancellationToken);
            if (!teamExists)
            {
                return Result<InvitationCreatedResult>.Failure(Error.NotFound("TEAM_NOT_FOUND", "Selected team does not exist in your company."));
            }
        }

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        if (await db.Invitations.AsNoTracking().AnyAsync(i => i.TenantId == tenantId && i.NormalizedEmail == normalizedEmail && i.Status == InvitationStatus.Pending, cancellationToken))
        {
            return Result<InvitationCreatedResult>.Failure(Error.Conflict("PENDING_INVITATION_EXISTS", "A pending invitation already exists for this email."));
        }

        if (await userAccountBridge.EmailExistsAsync(request.Email, cancellationToken))
        {
            return Result<InvitationCreatedResult>.Failure(Error.Conflict("USER_EMAIL_ALREADY_REGISTERED", "A user with this email already exists on the platform."));
        }

        await using var seatLimit = await LockSeatsAsync(tenantId, cancellationToken);
        if (await FindSeatErrorAsync(tenantId, utcNow, countPendingInvitations: true, cancellationToken) is { } seatError)
        {
            return Result<InvitationCreatedResult>.Failure(seatError);
        }

        var rawToken = GenerateToken();
        var tokenHash = HashSha256(rawToken);
        var expiresAt = utcNow.AddDays(InvitationValidityDays);

        var invitation = Invitation.Create(
            tenantId,
            request.Email,
            request.FullName,
            request.JobTitle,
            targetRole.Id,
            request.TeamId,
            request.DataScope,
            tokenHash,
            actorUserId,
            expiresAt);

        db.Invitations.Add(invitation);
        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "INVITATION_SENT", "Invitation", invitation.Id.ToString(), $"Invited {invitation.FullName} ({invitation.Email}) as {targetRole.Name}.", utcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_INVITATION_SENT", "Invitation", invitation.Id.ToString(), null, AuditJson.Serialize(new { email = invitation.Email, role = targetRole.Name }), AuditOperationResult.Success, ipAddress, tenantId));
        db.AddOutboxEvent(new EmployeeInvitedDomainEvent(Guid.CreateVersion7(), tenantId, invitation.Id, invitation.Email, invitation.FullName, targetRole.Id, secretProtector.Protect(rawToken), expiresAt, utcNow), tenantId);

        await db.SaveChangesAsync(cancellationToken);
        return Result<InvitationCreatedResult>.Success(new InvitationCreatedResult(MapInvitation(invitation, targetRole.Name), rawToken));
    }

    public async Task<Result<InvitationCreatedResult>> ResendInvitationAsync(Guid invitationId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var utcNow = clock.UtcNow;

        var invitation = await db.Invitations
            .Include(i => i.Role)
            .FirstOrDefaultAsync(i => i.Id == invitationId && i.TenantId == tenantId, cancellationToken);

        if (invitation is null)
        {
            return Result<InvitationCreatedResult>.Failure(Error.NotFound("INVITATION_NOT_FOUND", "Invitation not found."));
        }

        if (invitation.Status != InvitationStatus.Pending)
        {
            return Result<InvitationCreatedResult>.Failure(Error.Conflict("INVITATION_NOT_PENDING", $"Cannot resend an invitation with status '{invitation.Status}'."));
        }

        // An expired invitation gave its seat back, so it needs a free one again.
        await using var seatLimit = await LockSeatsAsync(tenantId, cancellationToken);
        if (invitation.ExpiresAtUtc <= utcNow
            && await FindSeatErrorAsync(tenantId, utcNow, countPendingInvitations: true, cancellationToken) is { } seatError)
        {
            return Result<InvitationCreatedResult>.Failure(seatError);
        }

        var rawToken = GenerateToken();
        invitation.Resend(HashSha256(rawToken), utcNow.AddDays(InvitationValidityDays));

        db.AddAuditEntry(clock, new AuditEntry("TEAM_INVITATION_RESENT", "Invitation", invitation.Id.ToString(), null, AuditJson.Serialize(new { resentCount = invitation.ResentCount }), AuditOperationResult.Success, ipAddress, tenantId));
        db.AddOutboxEvent(new EmployeeInvitedDomainEvent(Guid.CreateVersion7(), tenantId, invitation.Id, invitation.Email, invitation.FullName, invitation.RoleId, secretProtector.Protect(rawToken), invitation.ExpiresAtUtc, utcNow), tenantId);
        await db.SaveChangesAsync(cancellationToken);

        return Result<InvitationCreatedResult>.Success(new InvitationCreatedResult(MapInvitation(invitation, invitation.Role?.Name ?? string.Empty), rawToken));
    }

    public async Task<Result> CancelInvitationAsync(Guid invitationId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var invitation = await db.Invitations.FirstOrDefaultAsync(i => i.Id == invitationId && i.TenantId == tenantId, cancellationToken);
        if (invitation is null)
        {
            return Result.Failure(Error.NotFound("INVITATION_NOT_FOUND", "Invitation not found."));
        }

        if (invitation.Status != InvitationStatus.Pending)
        {
            return Result.Failure(Error.Conflict("INVITATION_NOT_PENDING", $"Cannot cancel an invitation with status '{invitation.Status}'."));
        }

        invitation.Cancel();
        db.AddAuditEntry(clock, new AuditEntry("TEAM_INVITATION_CANCELLED", "Invitation", invitation.Id.ToString(), AuditJson.Serialize(new { status = InvitationStatus.Pending }), AuditJson.Serialize(new { status = InvitationStatus.Cancelled }), AuditOperationResult.Success, ipAddress, tenantId));
        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<AcceptInvitationResponse>> AcceptInvitationAsync(AcceptInvitationRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var utcNow = clock.UtcNow;
        var hash = HashSha256(request.Token.Trim());

        using (tenantContext.BeginTemporarySystemBypass())
        {
            var invitation = await db.Invitations
                .Include(i => i.Role)
                .FirstOrDefaultAsync(i => i.TokenHash == hash, cancellationToken);

            if (invitation is null)
            {
                return Result<AcceptInvitationResponse>.Failure(Error.Validation("INVITATION_INVALID", "Invitation token is invalid."));
            }

            if (invitation.Status == InvitationStatus.Cancelled)
            {
                return Result<AcceptInvitationResponse>.Failure(Error.Validation("INVITATION_CANCELLED", "This invitation has been cancelled by the company."));
            }

            if (invitation.Status == InvitationStatus.Accepted)
            {
                return Result<AcceptInvitationResponse>.Failure(Error.Conflict("INVITATION_ALREADY_ACCEPTED", "This invitation has already been used."));
            }

            if (invitation.ExpiresAtUtc <= utcNow || invitation.Status == InvitationStatus.Expired)
            {
                invitation.MarkExpired();
                await db.SaveChangesAsync(cancellationToken);
                return Result<AcceptInvitationResponse>.Failure(Error.Validation("INVITATION_EXPIRED", "This invitation has expired. Ask your company admin to resend it."));
            }

            // The plan may have ended after the invitation was sent.
            await using var seatLimit = await LockSeatsAsync(invitation.TenantId, cancellationToken);
            if (await FindSeatErrorAsync(invitation.TenantId, utcNow, countPendingInvitations: false, cancellationToken) is { } seatError)
            {
                return Result<AcceptInvitationResponse>.Failure(seatError);
            }

            var displayName = string.IsNullOrWhiteSpace(request.FullName) ? invitation.FullName : request.FullName.Trim();
            var userResult = await userAccountBridge.CreateInvitedEmployeeUserAsync(
                invitation.TenantId,
                invitation.Email,
                displayName,
                request.PhoneNumber,
                request.Password,
                cancellationToken);

            if (userResult.IsFailure)
            {
                return Result<AcceptInvitationResponse>.Failure(userResult.Error);
            }

            var createdUser = userResult.Value;
            var isOwner = invitation.Role is { IsOwnerRole: true };

            var membership = CompanyMembership.Create(
                invitation.TenantId,
                createdUser.UserId,
                createdUser.Email,
                displayName,
                request.PhoneNumber,
                invitation.JobTitle,
                invitation.TeamId,
                invitation.DataScope,
                isCompanyOwner: isOwner,
                joinedAtUtc: utcNow);

            db.CompanyMemberships.Add(membership);
            db.MembershipRoles.Add(MembershipRole.Create(invitation.TenantId, membership.Id, invitation.RoleId));
            invitation.MarkAccepted(createdUser.UserId, utcNow);

            db.ActivityLogs.Add(ActivityLog.Create(invitation.TenantId, createdUser.UserId, ActorType.CompanyEmployee, "EMPLOYEE_JOINED", "CompanyMembership", membership.Id.ToString(), $"{displayName} accepted invitation and joined the company.", utcNow));
            db.AddAuditEntry(clock, new AuditEntry("TEAM_INVITATION_ACCEPTED", "CompanyMembership", membership.Id.ToString(), null, AuditJson.Serialize(new { email = createdUser.Email, roleId = invitation.RoleId }), AuditOperationResult.Success, ipAddress, invitation.TenantId, ActorType.CompanyEmployee), createdUser.UserId);
            db.AddOutboxEvent(new EmployeeJoinedDomainEvent(Guid.CreateVersion7(), invitation.TenantId, membership.Id, createdUser.UserId, createdUser.Email, utcNow), invitation.TenantId);

            await db.SaveChangesAsync(cancellationToken);

            return Result<AcceptInvitationResponse>.Success(new AcceptInvitationResponse(
                invitation.TenantId,
                membership.Id,
                createdUser.UserId,
                createdUser.Email,
                membership.FullName,
                membership.JobTitle));
        }
    }

    public async Task<Result<IReadOnlyList<MemberListItemDto>>> ListMembersAsync(
        MembershipStatus? status,
        Guid? roleId,
        Guid? teamId,
        string? search,
        CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var query = db.CompanyMemberships
            .AsNoTracking()
            .AsSplitQuery()
            .Where(m => m.TenantId == tenantId);

        if (status.HasValue)
        {
            query = query.Where(m => m.Status == status.Value);
        }

        if (teamId.HasValue)
        {
            query = query.Where(m => m.TeamId == teamId.Value);
        }

        if (roleId.HasValue)
        {
            query = query.Where(m => m.MembershipRoles.Any(mr => mr.RoleId == roleId.Value));
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(m => m.FullName.Contains(term) || m.Email.Contains(term) || m.JobTitle.Contains(term));
        }

        var items = await query
            .OrderBy(m => m.FullName)
            .Take(MaxListSize)
            .Select(m => new MemberListItemDto(
                m.Id,
                m.UserId,
                m.Email,
                m.FullName,
                m.PhoneNumber,
                m.JobTitle,
                m.TeamId,
                m.Team != null ? m.Team.Name : null,
                m.DataScope,
                m.IsCompanyOwner,
                m.Status,
                m.JoinedAtUtc,
                m.MembershipRoles
                    .Where(mr => mr.Role != null && !mr.Role.IsDeleted)
                    .Select(mr => new RoleSummaryDto(mr.Role!.Id, mr.Role.Name, mr.Role.IsSystemDefault, mr.Role.IsOwnerRole))
                    .ToList()))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<MemberListItemDto>>.Success(items);
    }

    public async Task<Result<MemberDetailDto>> GetMemberDetailAsync(Guid membershipId, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var member = await db.CompanyMemberships
            .AsNoTracking()
            .AsSplitQuery()
            .Where(m => m.Id == membershipId && m.TenantId == tenantId)
            .Select(m => new
            {
                m.Id,
                m.UserId,
                m.Email,
                m.FullName,
                m.PhoneNumber,
                m.JobTitle,
                m.TeamId,
                TeamName = m.Team != null ? m.Team.Name : null,
                m.DataScope,
                m.IsCompanyOwner,
                m.Status,
                m.JoinedAtUtc,
                Roles = m.MembershipRoles
                    .Where(mr => mr.Role != null && !mr.Role.IsDeleted)
                    .Select(mr => new RoleSummaryDto(mr.Role!.Id, mr.Role.Name, mr.Role.IsSystemDefault, mr.Role.IsOwnerRole))
                    .ToList(),
                Overrides = m.PermissionOverrides
                    .Where(o => !o.IsDeleted)
                    .Select(o => new PermissionOverrideDto(o.PermissionKey, o.IsGranted, o.Reason))
                    .ToList()
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (member is null)
        {
            return Result<MemberDetailDto>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var effective = await permissionEvaluator.GetEffectivePermissionsAsync(
            member.UserId, tenantId, ActorType.CompanyEmployee, tenantContext.CompanyType, cancellationToken);

        return Result<MemberDetailDto>.Success(new MemberDetailDto(
            member.Id,
            member.UserId,
            member.Email,
            member.FullName,
            member.PhoneNumber,
            member.JobTitle,
            member.TeamId,
            member.TeamName,
            member.DataScope,
            member.IsCompanyOwner,
            member.Status,
            member.JoinedAtUtc,
            member.Roles,
            member.Overrides.OrderBy(o => o.PermissionKey).ToList(),
            effective?.Permissions.OrderBy(p => p).ToList() ?? []));
    }

    public async Task<Result<MemberDetailDto>> UpdateMemberAsync(Guid membershipId, UpdateMemberRequest request, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;

        var member = await db.CompanyMemberships
            .Include(m => m.MembershipRoles)
            .FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);

        if (member is null)
        {
            return Result<MemberDetailDto>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, cancellationToken);
        if (actorEffective is null)
        {
            return Result<MemberDetailDto>.Failure(Error.Forbidden("FORBIDDEN", "Actor permissions could not be verified."));
        }

        if (member.IsCompanyOwner && !actorEffective.IsCompanyOwner)
        {
            return Result<MemberDetailDto>.Failure(Error.Forbidden("CANNOT_MODIFY_COMPANY_OWNER", "Only a Company Owner may modify another Company Owner."));
        }

        // BR-04: widening a data scope beyond your own (for a colleague or for yourself) is an escalation too.
        if (request.DataScope > member.DataScope && request.DataScope > actorEffective.DataScope)
        {
            db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { attemptedDataScope = request.DataScope }), AuditOperationResult.Denied, ipAddress, tenantId));
            await db.SaveChangesAsync(cancellationToken);
            return Result<MemberDetailDto>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", "You cannot grant a wider data scope than your own."));
        }

        if (request.TeamId.HasValue)
        {
            var teamExists = await db.Teams.AsNoTracking().AnyAsync(t => t.Id == request.TeamId.Value && t.TenantId == tenantId, cancellationToken);
            if (!teamExists)
            {
                return Result<MemberDetailDto>.Failure(Error.NotFound("TEAM_NOT_FOUND", "Selected team not found."));
            }
        }

        var rolesChanged = false;
        if (request.RoleIds is not null)
        {
            var requestedIds = request.RoleIds.Distinct().ToList();
            if (requestedIds.Count == 0)
            {
                return Result<MemberDetailDto>.Failure(Error.Validation("ROLE_REQUIRED", "An employee must have at least one role."));
            }

            var targetRoles = await db.Roles
                .Include(r => r.RolePermissions)
                .Where(r => r.TenantId == tenantId && requestedIds.Contains(r.Id))
                .ToListAsync(cancellationToken);

            if (targetRoles.Count != requestedIds.Count)
            {
                return Result<MemberDetailDto>.Failure(Error.NotFound("ROLE_NOT_FOUND", "One or more selected roles do not exist in your company."));
            }

            // Anti-Privilege Escalation check
            foreach (var role in targetRoles)
            {
                if ((role.IsOwnerRole && !actorEffective.IsCompanyOwner) ||
                    role.RolePermissions.Any(rp => !actorEffective.Has(rp.PermissionKey)))
                {
                    db.AddAuditEntry(clock, new AuditEntry("SECURITY_PRIVILEGE_ESCALATION_BLOCKED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { attemptedRole = role.Name }), AuditOperationResult.Denied, ipAddress, tenantId));
                    await db.SaveChangesAsync(cancellationToken);
                    return Result<MemberDetailDto>.Failure(Error.Forbidden("PRIVILEGE_ESCALATION_BLOCKED", "You cannot assign a role containing permissions you do not possess."));
                }
            }

            var willStillBeOwner = targetRoles.Any(r => r.IsOwnerRole);
            if (member.IsCompanyOwner && !willStillBeOwner)
            {
                var otherActiveOwners = await db.CompanyMemberships.AsNoTracking().CountAsync(
                    m => m.TenantId == tenantId && m.IsCompanyOwner && m.Status == MembershipStatus.Active && m.Id != member.Id,
                    cancellationToken);
                if (otherActiveOwners == 0)
                {
                    return Result<MemberDetailDto>.Failure(Error.Conflict("LAST_COMPANY_OWNER_PROTECTED", "Cannot remove Company Owner role from the last active Company Owner."));
                }
            }

            db.MembershipRoles.RemoveRange(member.MembershipRoles);
            foreach (var r in targetRoles)
            {
                db.MembershipRoles.Add(MembershipRole.Create(tenantId, member.Id, r.Id));
            }

            member.SetOwnerFlag(willStillBeOwner);
            rolesChanged = true;
        }

        member.UpdateDetails(request.FullName, request.PhoneNumber, request.JobTitle, request.TeamId, request.DataScope);

        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "EMPLOYEE_UPDATED", "CompanyMembership", member.Id.ToString(), $"Updated profile/roles for {member.FullName}.", clock.UtcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_MEMBER_UPDATED", "CompanyMembership", member.Id.ToString(), null, AuditJson.Serialize(new { jobTitle = member.JobTitle, dataScope = member.DataScope, rolesChanged }), AuditOperationResult.Success, ipAddress, tenantId));

        await db.SaveChangesAsync(cancellationToken);
        return await GetMemberDetailAsync(member.Id, cancellationToken);
    }

    /// <summary>Held from <see cref="FindSeatErrorAsync"/> until the save, so that requests sent together share the free seats.</summary>
    private Task<IAsyncDisposable> LockSeatsAsync(Guid tenantId, CancellationToken cancellationToken)
        => db.LockCompanyAsync(tenantId, "seat-limit", cancellationToken);

    /// <summary>Employees already in the company keep their access when a plan shrinks; only new seats are refused.</summary>
    private async Task<Error?> FindSeatErrorAsync(
        Guid tenantId,
        DateTime utcNow,
        bool countPendingInvitations,
        CancellationToken cancellationToken)
    {
        var plan = await entitlements.GetAsync(tenantId, cancellationToken);
        if (plan.IsStopped)
        {
            return PlanErrors.PlanRequired;
        }

        if (plan.MaxSeats is not { } maxSeats)
        {
            return null;
        }

        var usedSeats = await db.CompanyMemberships.AsNoTracking()
            .CountAsync(m => m.TenantId == tenantId && m.Status != MembershipStatus.Deactivated, cancellationToken);
        if (countPendingInvitations)
        {
            usedSeats += await db.Invitations.AsNoTracking().CountAsync(
                i => i.TenantId == tenantId && i.Status == InvitationStatus.Pending && i.ExpiresAtUtc > utcNow,
                cancellationToken);
        }

        return usedSeats < maxSeats
            ? null
            : Error.Conflict("SEAT_LIMIT_REACHED", $"Your plan includes {maxSeats} seats and all are in use. Upgrade the plan or add a seat.");
    }

    public async Task<Result> DeactivateMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var utcNow = clock.UtcNow;

        var member = await db.CompanyMemberships.FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);
        if (member is null)
        {
            return Result.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, cancellationToken);
        if (member.IsCompanyOwner && (actorEffective is null || !actorEffective.IsCompanyOwner))
        {
            return Result.Failure(Error.Forbidden("CANNOT_MODIFY_COMPANY_OWNER", "Only a Company Owner can deactivate a Company Owner."));
        }

        if (member.IsCompanyOwner)
        {
            var otherActiveOwners = await db.CompanyMemberships.AsNoTracking().CountAsync(
                m => m.TenantId == tenantId && m.IsCompanyOwner && m.Status == MembershipStatus.Active && m.Id != member.Id,
                cancellationToken);
            if (otherActiveOwners == 0)
            {
                return Result.Failure(Error.Conflict("LAST_COMPANY_OWNER_PROTECTED", "Cannot deactivate the last active Company Owner."));
            }
        }

        member.Deactivate();
        await userAccountBridge.DeactivateUserAndRevokeAllSessionsAsync(member.UserId, "EMPLOYEE_DEACTIVATED", cancellationToken);

        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "EMPLOYEE_DEACTIVATED", "CompanyMembership", member.Id.ToString(), $"Deactivated employee {member.FullName} and terminated all active sessions.", utcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_MEMBER_DEACTIVATED", "CompanyMembership", member.Id.ToString(), AuditJson.Serialize(new { status = MembershipStatus.Active }), AuditJson.Serialize(new { status = MembershipStatus.Deactivated, sessionsRevoked = true }), AuditOperationResult.Success, ipAddress, tenantId));
        db.AddOutboxEvent(new EmployeeLifecycleChangedDomainEvent(Guid.CreateVersion7(), tenantId, member.Id, member.UserId, "DEACTIVATED", utcNow), tenantId);

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> ReactivateMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var utcNow = clock.UtcNow;

        var member = await db.CompanyMemberships.FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);
        if (member is null)
        {
            return Result.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, cancellationToken);
        if (member.IsCompanyOwner && actorEffective is not { IsCompanyOwner: true })
        {
            return Result.Failure(Error.Forbidden("CANNOT_MODIFY_COMPANY_OWNER", "Only a Company Owner can reactivate a Company Owner."));
        }

        if (member.Status != MembershipStatus.Deactivated)
        {
            return Result.Failure(Error.Conflict("MEMBER_NOT_DEACTIVATED", $"Only Deactivated employees can be reactivated (current: '{member.Status}')."));
        }

        await using var seatLimit = await LockSeatsAsync(tenantId, cancellationToken);
        if (await FindSeatErrorAsync(tenantId, utcNow, countPendingInvitations: true, cancellationToken) is { } seatError)
        {
            return Result.Failure(seatError);
        }

        member.Reactivate();
        await userAccountBridge.ReactivateUserAsync(member.UserId, cancellationToken);

        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "EMPLOYEE_REACTIVATED", "CompanyMembership", member.Id.ToString(), $"Reactivated employee {member.FullName}.", utcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_MEMBER_REACTIVATED", "CompanyMembership", member.Id.ToString(), AuditJson.Serialize(new { status = MembershipStatus.Deactivated }), AuditJson.Serialize(new { status = MembershipStatus.Active }), AuditOperationResult.Success, ipAddress, tenantId));
        db.AddOutboxEvent(new EmployeeLifecycleChangedDomainEvent(Guid.CreateVersion7(), tenantId, member.Id, member.UserId, "REACTIVATED", utcNow), tenantId);

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> DeleteMemberAsync(Guid membershipId, string? ipAddress, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var actorUserId = tenantContext.UserId!.Value;
        var utcNow = clock.UtcNow;

        var member = await db.CompanyMemberships.FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);
        if (member is null)
        {
            return Result.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var actorEffective = await permissionEvaluator.GetEffectivePermissionsAsync(actorUserId, tenantId, tenantContext.ActorType, tenantContext.CompanyType, cancellationToken);
        if (member.IsCompanyOwner && (actorEffective is null || !actorEffective.IsCompanyOwner))
        {
            return Result.Failure(Error.Forbidden("CANNOT_MODIFY_COMPANY_OWNER", "Only a Company Owner can delete a Company Owner."));
        }

        if (member.IsCompanyOwner)
        {
            var otherActiveOwners = await db.CompanyMemberships.AsNoTracking().CountAsync(
                m => m.TenantId == tenantId && m.IsCompanyOwner && m.Status == MembershipStatus.Active && m.Id != member.Id,
                cancellationToken);
            if (otherActiveOwners == 0)
            {
                return Result.Failure(Error.Conflict("LAST_COMPANY_OWNER_PROTECTED", "Cannot delete the last active Company Owner."));
            }
        }

        // Cancel any pending invitations created for this email
        var pendingInvites = await db.Invitations
            .Where(i => i.TenantId == tenantId && i.NormalizedEmail == member.Email.ToUpperInvariant() && i.Status == InvitationStatus.Pending)
            .ToListAsync(cancellationToken);
        foreach (var inv in pendingInvites)
        {
            inv.Cancel();
        }

        member.MarkDeleted(utcNow, actorUserId);

        // Immediately terminate ALL Web & Mobile sessions & tokens; AuditLogs & historical records remain untouched!
        await userAccountBridge.SoftDeleteUserAndRevokeAllSessionsAsync(member.UserId, actorUserId, "EMPLOYEE_DELETED", cancellationToken);

        db.ActivityLogs.Add(ActivityLog.Create(tenantId, actorUserId, ActorType.CompanyEmployee, "EMPLOYEE_DELETED", "CompanyMembership", member.Id.ToString(), $"Deleted employee {member.FullName} (sessions revoked; operational & audit history preserved).", utcNow));
        db.AddAuditEntry(clock, new AuditEntry("TEAM_MEMBER_DELETED", "CompanyMembership", member.Id.ToString(), AuditJson.Serialize(new { email = member.Email }), AuditJson.Serialize(new { status = "Deleted", sessionsRevoked = true, auditHistoryPreserved = true }), AuditOperationResult.Success, ipAddress, tenantId));
        db.AddOutboxEvent(new EmployeeLifecycleChangedDomainEvent(Guid.CreateVersion7(), tenantId, member.Id, member.UserId, "DELETED", utcNow), tenantId);

        await db.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<EmployeeActivityDto>>> GetMemberActivityAsync(Guid membershipId, int limit, CancellationToken cancellationToken = default)
    {
        var tenantId = tenantContext.TenantId!.Value;
        var member = await db.CompanyMemberships
            .IgnoreQueryFilters()
            .AsNoTracking()
            .FirstOrDefaultAsync(m => m.Id == membershipId && m.TenantId == tenantId, cancellationToken);

        if (member is null)
        {
            return Result<IReadOnlyList<EmployeeActivityDto>>.Failure(Error.NotFound("MEMBER_NOT_FOUND", "Employee not found."));
        }

        var safeLimit = Math.Clamp(limit, 1, 100);
        var items = await db.ActivityLogs
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId && (a.UserId == member.UserId || a.EntityId == member.Id.ToString()))
            .OrderByDescending(a => a.OccurredAtUtc)
            .Take(safeLimit)
            .Select(a => new EmployeeActivityDto(a.Id, a.ActivityType, a.EntityType, a.EntityId, a.Summary, a.MetadataJson, a.OccurredAtUtc))
            .ToListAsync(cancellationToken);

        return Result<IReadOnlyList<EmployeeActivityDto>>.Success(items);
    }

    private async Task<bool> IsValidLeaderAsync(Guid tenantId, Guid? membershipId, CancellationToken cancellationToken)
        => membershipId is null
            || await db.CompanyMemberships.AsNoTracking().AnyAsync(
                m => m.Id == membershipId && m.TenantId == tenantId && m.Status == MembershipStatus.Active,
                cancellationToken);

    private static InvitationDto MapInvitation(Invitation i, string roleName) => new(
        i.Id,
        i.Email,
        i.FullName,
        i.JobTitle,
        i.RoleId,
        roleName,
        i.TeamId,
        i.DataScope,
        i.Status,
        i.ExpiresAtUtc,
        i.ResentCount,
        i.CreatedAtUtc,
        i.AcceptedAtUtc);

    private static string GenerateToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }

    private static string HashSha256(string raw)
        => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));
}
