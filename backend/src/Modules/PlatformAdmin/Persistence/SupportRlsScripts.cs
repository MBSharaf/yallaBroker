namespace Platform.Modules.PlatformAdmin.Persistence;

/// <summary>A company reaches only its own support tickets, even with raw SQL. The platform team reads them under system bypass.</summary>
public static class SupportRlsScripts
{
    private static readonly string[] Tables = ["SupportTickets", "SupportMessages"];

    public static readonly string Up = $"""
        CREATE SECURITY POLICY [sec].[SupportIsolationPolicy]
        {string.Join(",\n", Tables.SelectMany(Predicates))}
        WITH (STATE = ON, SCHEMABINDING = ON);
        """;

    public const string Down = "DROP SECURITY POLICY IF EXISTS [sec].[SupportIsolationPolicy];";

    private static IEnumerable<string> Predicates(string table)
    {
        const string Predicate = "PREDICATE [sec].[fn_SingleTenantPredicate]([TenantId])";
        yield return $"ADD FILTER {Predicate} ON [adm].[{table}]";
        foreach (var moment in new[] { "AFTER INSERT", "AFTER UPDATE", "BEFORE UPDATE", "BEFORE DELETE" })
        {
            yield return $"ADD BLOCK {Predicate} ON [adm].[{table}] {moment}";
        }
    }
}
