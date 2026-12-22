import { runTestSql } from '../../../e2e/test-api';

/**
 * Copies one real row until the table holds `count` more. `values` are SQL expressions for the columns that must differ;
 * `n` is the number of the copy.
 */
function copyRow(table: string, id: string, count: number, values: Record<string, string>) {
  const cases = Object.entries({ Id: 'NEWID()', ...values })
    .map(([column, expression]) => `WHEN '${column}' THEN N'${expression.replaceAll("'", "''")}'`)
    .join(' ');
  return `
DECLARE @columns nvarchar(max), @values nvarchar(max), @insert nvarchar(max);
SELECT @columns = STRING_AGG(CAST(QUOTENAME(name) AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY column_id),
       @values = STRING_AGG(CAST(CASE name ${cases} ELSE 't.' + QUOTENAME(name) END AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY column_id)
FROM sys.columns WHERE object_id = OBJECT_ID('${table}') AND TYPE_NAME(system_type_id) <> 'timestamp' AND is_computed = 0 AND is_identity = 0;
SET @insert = N'INSERT INTO ${table} (' + @columns + N') SELECT ' + @values + N'
FROM (SELECT TOP (${count}) ROW_NUMBER() OVER (ORDER BY (SELECT 1)) AS n FROM sys.all_objects a CROSS JOIN sys.all_objects b) AS numbers
CROSS JOIN ${table} AS t WHERE t.Id = ''${id}''';
EXEC (@insert);
GO
`;
}

/** The queries that cost the database most since it started: seconds in all, runs, average ms and processor ms, pages read per run, text. Then what they waited for. */
export const costliestQueries = () => runTestSql(`
SELECT TOP (15) CONCAT(CAST(s.total_elapsed_time / 1e6 AS decimal(9,1)), 's | ', s.execution_count, ' runs | ', s.total_elapsed_time / 1000 / s.execution_count, ' ms (cpu ', s.total_worker_time / 1000 / s.execution_count, ') | ',
  s.total_logical_reads / s.execution_count, ' pages | ', LEFT(REPLACE(REPLACE(SUBSTRING(t.text, s.statement_start_offset / 2 + 1, 900), CHAR(13), ''), CHAR(10), ' '), 900))
FROM sys.dm_exec_query_stats s CROSS APPLY sys.dm_exec_sql_text(s.sql_handle) t WHERE t.text NOT LIKE '%numbers%' ORDER BY s.total_elapsed_time DESC;
SELECT TOP (8) CONCAT('waited ', wait_time_ms / 1000, 's for ', wait_type) FROM sys.dm_os_wait_stats
WHERE wait_type LIKE 'LCK%' OR wait_type LIKE 'PAGE%' OR wait_type LIKE 'CX%' OR wait_type IN ('SOS_SCHEDULER_YIELD', 'THREADPOOL', 'RESOURCE_SEMAPHORE', 'WRITELOG') ORDER BY wait_time_ms DESC;
SELECT CONCAT('row versions for readers: ', is_read_committed_snapshot_on) FROM sys.databases WHERE name = DB_NAME();`);

export const SIZES = { projects: 200, units: 50_000, leads: 50_000, messages: 5_000 };

export function fillLargeTables(ids: { project: string; unit: string; lead: string; message: string }) {
  runTestSql(`GO
${copyRow('cat.Projects', ids.project, SIZES.projects, {
  Name: "CONCAT(t.Name, ' ', n)",
  City: "CHOOSE(n % 4 + 1, N'Cairo', N'Giza', N'Matrouh', N'Alexandria')",
})}
SELECT Id, ROW_NUMBER() OVER (ORDER BY Id) - 1 AS position INTO #projects FROM cat.Projects WHERE Id <> '${ids.project}';
GO
${copyRow('cat.Units', ids.unit, SIZES.units, {
  Code: "CONCAT('LT-', n)",
  Price: '1000000 + (n * 7919) % 20000000',
  AreaSqm: '60 + n % 300',
  Bedrooms: '1 + n % 5',
  ProjectId: `(SELECT Id FROM #projects WHERE position = n % ${SIZES.projects})`,
})}
${copyRow('crm.Leads', ids.lead, SIZES.leads, {
  ReferenceCode: "CONCAT('LT-', n)",
  CustomerFullName: "CONCAT(N'Customer ', n)",
  CustomerPhone: "CONCAT('+2010', RIGHT(CONCAT('00000000', n), 8))",
  SubmittedAtUtc: 'DATEADD(minute, -n, t.SubmittedAtUtc)',
  LastActivityAtUtc: 'DATEADD(minute, -n, t.LastActivityAtUtc)',
})}
${copyRow('cht.ChatMessages', ids.message, SIZES.messages, {
  ClientMessageId: 'CONVERT(nvarchar(36), NEWID())',
  CreatedAtUtc: 'DATEADD(second, -n, t.CreatedAtUtc)',
})}
EXEC sp_updatestats;
`);
}
