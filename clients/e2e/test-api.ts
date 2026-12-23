import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Not the port of `run-api.ps1`, so that the tests never write to a developer's own database. */
export const TEST_API = 'http://localhost:5081';
export const ADMIN_EMAIL = 'admin@e2e.example.com';
export const adminPassword = () => fromSetup('E2E_ADMIN_PASSWORD');
export const emailFolder = () => fromSetup('E2E_EMAIL_FOLDER');

const API_PROJECT = join(import.meta.dirname, '../../backend/src/Platform.Api');
const SQL_IMAGE = 'mcr.microsoft.com/mssql/server:2022-latest';
const DATABASE = 'YallaBrokerE2E';
const START_LIMIT_MS = 120_000;

function fromSetup(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing: the tests must start through the Playwright config`);
  return value;
}

const randomPassword = () => `Aa1!${randomBytes(18).toString('hex')}`;
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Runs SQL on the test database, past the tenant rules. For filling large tables only. */
export function runTestSql(query: string) {
  const args = ['exec', '--interactive', fromSetup('E2E_SQL_CONTAINER'), '/opt/mssql-tools18/bin/sqlcmd', '-S', 'localhost', '-U', 'sa', '-P', fromSetup('E2E_SQL_PASSWORD')];
  // -I: filtered indexes need quoted identifiers. -b: an error stops the test.
  return execFileSync('docker', [...args, '-C', '-I', '-b', '-h', '-1', '-W', '-d', DATABASE], {
    input: `SET NOCOUNT ON;\nEXEC sp_set_session_context N'IsSystemBypass', 1;\n${query}\n`,
    encoding: 'utf8',
  }).trim();
}

async function waitUntil(what: string, isReady: () => boolean | Promise<boolean>) {
  const deadline = Date.now() + START_LIMIT_MS;
  while (!(await isReady())) {
    if (Date.now() > deadline) throw new Error(`${what} did not start in time`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

async function startSqlServer(password: string) {
  const container = docker(
    'run', '--detach', '--rm', '--publish', '127.0.0.1::1433', '--env', 'ACCEPT_EULA=Y', '--env', `MSSQL_SA_PASSWORD=${password}`, SQL_IMAGE,
  );
  const stop = () => void docker('stop', '--time', '1', container);
  try {
    await waitUntil('SQL Server', () => {
      try {
        docker('exec', container, '/opt/mssql-tools18/bin/sqlcmd', '-S', 'localhost', '-U', 'sa', '-P', password, '-C', '-Q', 'SELECT 1');
        return true;
      } catch {
        return false;
      }
    });
    return { container, address: docker('port', container, '1433').split('\n')[0]?.trim().replace(':', ','), stop };
  } catch (error) {
    stop();
    throw error;
  }
}

/**
 * Starts the real API on a new SQL Server container and removes both after the tests. It needs Docker and the .NET SDK.
 * Every password is made for this run, and emails and files go to a temporary folder.
 */
export default async function startTestApi() {
  if (await fetch(`${TEST_API}/health`).then(() => true, () => false)) throw new Error(`Something already uses ${TEST_API}`);
  // Release, so that an API running from the Debug folder does not lock the build.
  execFileSync('dotnet', ['build', API_PROJECT, '--configuration', 'Release', '--nologo', '--verbosity', 'quiet'], { stdio: 'inherit' });

  const folder = mkdtempSync(join(tmpdir(), 'yallabroker-e2e-'));
  const sqlPassword = randomPassword();
  const sql = await startSqlServer(sqlPassword);
  process.env.E2E_SQL_CONTAINER = sql.container;
  process.env.E2E_SQL_PASSWORD = sqlPassword;
  process.env.E2E_ADMIN_PASSWORD = randomPassword();
  process.env.E2E_EMAIL_FOLDER = join(folder, 'emails');

  const logFile = join(folder, 'api.log');
  const log = openSync(logFile, 'w');
  const api = spawn('dotnet', [join(API_PROJECT, 'bin/Release/net10.0/Platform.Api.dll')], {
    cwd: API_PROJECT,
    stdio: ['ignore', log, log],
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      Auth__RequireAdminMfa: 'false',
      ASPNETCORE_URLS: TEST_API,
      SQL_SERVER_CONNECTION_STRING: `Server=${sql.address};Database=${DATABASE};User Id=sa;Password=${sqlPassword};TrustServerCertificate=True`,
      REDIS_CONNECTION_STRING: '',
      // Every test comes from one address. The limits have their own integration tests.
      RateLimiting__DefaultPerMinute: '100000',
      RateLimiting__CredentialsPerMinute: '100000',
      STORAGE_PROVIDER: 'Local',
      Auth__LocalStorageFolder: join(folder, 'storage'),
      WEB_APP_BASE_URL: 'http://localhost:4173',
      EMAIL_DROP_FOLDER: process.env.E2E_EMAIL_FOLDER,
      JWT_SIGNING_KEY: randomBytes(48).toString('hex'),
      AI_WEBHOOK_MASTER_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      PAYMOB_USE_SANDBOX: 'true',
      PAYMOB_SANDBOX_HMAC_SECRET: randomBytes(32).toString('hex'),
      PLATFORM_ADMIN_EMAIL: ADMIN_EMAIL,
      PLATFORM_ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD,
    },
  });
  closeSync(log);

  const stop = async () => {
    if (api.exitCode === null) {
      const exited = new Promise((resolve) => api.once('exit', resolve));
      api.kill();
      await exited;
    }
    sql.stop();
    rmSync(folder, { recursive: true, force: true });
  };

  try {
    await waitUntil('The API', () => {
      if (api.exitCode !== null) throw new Error('The API stopped while starting');
      return fetch(`${TEST_API}/health/ready`).then((response) => response.ok, () => false);
    });
  } catch (error) {
    const lastLines = readFileSync(logFile, 'utf8').slice(-4000);
    await stop();
    throw new Error(`${String(error)}\n${lastLines}`, { cause: error });
  }
  return stop;
}
