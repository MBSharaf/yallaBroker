using Microsoft.EntityFrameworkCore;
using Platform.Infrastructure.Persistence;
using Platform.Modules.Teams.Domain;
using Platform.Shared.Abstractions;

namespace Platform.Modules.Teams.Persistence;

public sealed class TeamsDbContext(
    DbContextOptions<TeamsDbContext> options,
    ITenantContext tenantContext) : ModuleDbContextBase(options, tenantContext)
{
    public DbSet<TeamGroup> Teams => Set<TeamGroup>();
    public DbSet<CompanyMembership> CompanyMemberships => Set<CompanyMembership>();
    public DbSet<Invitation> Invitations => Set<Invitation>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<MembershipRole> MembershipRoles => Set<MembershipRole>();
    public DbSet<UserPermissionOverride> UserPermissionOverrides => Set<UserPermissionOverride>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        var isSqlServer = Database.IsSqlServer();
        var schema = isSqlServer ? "tms" : null;
        var dtType = isSqlServer ? "datetime2(3)" : "TEXT";
        var notDeletedFilter = isSqlServer ? "[IsDeleted] = 0" : "\"IsDeleted\" = 0";

        ConfigureSharedFoundationTables(modelBuilder, excludeFromMigrations: true);

        modelBuilder.Entity<TeamGroup>(entity =>
        {
            entity.ToTable("Teams", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(500);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);

            entity.HasIndex(x => new { x.TenantId, x.Name })
                .IsUnique()
                .HasDatabaseName("UQ_Teams_TenantId_Name")
                .HasFilter(notDeletedFilter);
        });

        modelBuilder.Entity<CompanyMembership>(entity =>
        {
            entity.ToTable("CompanyMemberships", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Email).HasMaxLength(256).IsRequired();
            entity.Property(x => x.FullName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.PhoneNumber).HasMaxLength(50);
            entity.Property(x => x.JobTitle).HasMaxLength(150).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.JoinedAtUtc).HasColumnType(dtType);

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken();
            }

            entity.HasOne(x => x.Team)
                .WithMany()
                .HasForeignKey(x => x.TeamId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.TenantId, x.UserId })
                .IsUnique()
                .HasDatabaseName("UQ_Memberships_TenantId_UserId")
                .HasFilter(notDeletedFilter);

            entity.HasIndex(x => new { x.TenantId, x.Status })
                .HasDatabaseName("IX_Memberships_TenantId_Status");

            // Every chat message asks for the name of its writer, without knowing the company.
            entity.HasIndex(x => x.UserId)
                .HasDatabaseName("IX_Memberships_UserId")
                .HasFilter(notDeletedFilter);
        });

        modelBuilder.Entity<Invitation>(entity =>
        {
            entity.ToTable("Invitations", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Email).HasMaxLength(256).IsRequired();
            entity.Property(x => x.NormalizedEmail).HasMaxLength(256).IsRequired();
            entity.Property(x => x.FullName).HasMaxLength(200).IsRequired();
            entity.Property(x => x.JobTitle).HasMaxLength(150).IsRequired();
            entity.Property(x => x.TokenHash).HasMaxLength(64).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.ExpiresAtUtc).HasColumnType(dtType);
            entity.Property(x => x.AcceptedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.Role)
                .WithMany()
                .HasForeignKey(x => x.RoleId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => x.TokenHash)
                .IsUnique()
                .HasDatabaseName("UQ_Invitations_TokenHash");

            entity.HasIndex(x => new { x.TenantId, x.NormalizedEmail, x.Status })
                .HasDatabaseName("IX_Invitations_Tenant_Email_Status");
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.ToTable("Roles", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(120).IsRequired();
            entity.Property(x => x.NormalizedName).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(500).IsRequired();
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);

            if (isSqlServer)
            {
                entity.Property(x => x.RowVersion).IsRowVersion().IsConcurrencyToken();
            }
            else
            {
                entity.Property(x => x.RowVersion).IsConcurrencyToken();
            }

            entity.HasIndex(x => new { x.TenantId, x.NormalizedName })
                .IsUnique()
                .HasDatabaseName("UQ_Roles_TenantId_NormalizedName")
                .HasFilter(notDeletedFilter);
        });

        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.ToTable("RolePermissions", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PermissionKey).HasMaxLength(100).IsRequired();

            entity.HasOne(x => x.Role)
                .WithMany(r => r.RolePermissions)
                .HasForeignKey(x => x.RoleId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.RoleId, x.PermissionKey })
                .IsUnique()
                .HasDatabaseName("UQ_RolePermissions_RoleId_Key");
        });

        modelBuilder.Entity<MembershipRole>(entity =>
        {
            entity.ToTable("MembershipRoles", schema);
            entity.HasKey(x => x.Id);

            entity.HasOne(x => x.Membership)
                .WithMany(m => m.MembershipRoles)
                .HasForeignKey(x => x.MembershipId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasOne(x => x.Role)
                .WithMany(r => r.MembershipRoles)
                .HasForeignKey(x => x.RoleId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.MembershipId, x.RoleId })
                .IsUnique()
                .HasDatabaseName("UQ_MembershipRoles_Membership_Role");
        });

        modelBuilder.Entity<UserPermissionOverride>(entity =>
        {
            entity.ToTable("UserPermissionOverrides", schema);
            entity.HasKey(x => x.Id);
            entity.Property(x => x.PermissionKey).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Reason).HasMaxLength(300);
            entity.Property(x => x.CreatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.UpdatedAtUtc).HasColumnType(dtType);
            entity.Property(x => x.DeletedAtUtc).HasColumnType(dtType);

            entity.HasOne(x => x.Membership)
                .WithMany(m => m.PermissionOverrides)
                .HasForeignKey(x => x.MembershipId)
                .OnDelete(DeleteBehavior.NoAction);

            entity.HasIndex(x => new { x.TenantId, x.MembershipId, x.PermissionKey })
                .IsUnique()
                .HasDatabaseName("UQ_UserPermOverrides_Tenant_Membership_Key")
                .HasFilter(notDeletedFilter);
        });

        ApplyGlobalFilters(modelBuilder);
    }
}
