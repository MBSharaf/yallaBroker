import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { ADMIN_EMAIL, adminPassword, TEST_API } from '../../../e2e/test-api';
import { approvedCompany, bearer, PASSWORD, PHONE, V1 } from '../e2e/api';
import { costliestQueries, fillLargeTables, SIZES } from './large-tables';

test('people browse, search, chat, sign in and upload at the same time', async ({ request }) => {
  const developerOwner = 'load.dev@example.com';
  const brokerOwner = 'load.brk@example.com';
  const developerId = await approvedCompany(request, 1, 'Load Developer', developerOwner);
  await approvedCompany(request, 2, 'Load Brokerage', brokerOwner);
  const developer = await bearer(request, developerOwner, PASSWORD);
  const broker = await bearer(request, brokerOwner, PASSWORD);
  const admin = await bearer(request, ADMIN_EMAIL, adminPassword());

  const created = async (path: string, headers: Record<string, string>, body: object) => {
    const response = await request.post(`${V1}${path}`, { headers, data: body });
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true);
    return (await response.json()) as { id: string };
  };
  const project = await created('/developer/projects', developer, { name: 'Lagoon', type: 1, city: 'Matrouh', district: 'North Coast' });
  const unit = await created('/developer/units', developer, { projectId: project.id, code: 'LG-1', type: 1, areaSqm: 140, price: 9_000_000 });
  await request.post(`${V1}/developer/projects/${project.id}/status`, { headers: developer, data: { status: 2 } });
  await created('/crm/leads', broker, {
    developerTenantId: developerId, projectId: project.id, customerFullName: 'Customer', customerPhone: '+201001234567', currencyCode: 'EGP', leadSource: 'Broker Network',
  });
  const leads = (await (await request.get(`${V1}/crm/leads`, { headers: developer })).json()) as { items: { id: string }[] };
  const started = await request.post(`${V1}/chat/conversations`, { headers: broker, data: { developerTenantId: developerId, projectId: project.id } });
  const { summary: conversation } = (await started.json()) as { summary: { id: string } };
  const message = await created(`/chat/conversations/${conversation.id}/messages`, broker, { messageType: 1, textContent: 'Hello' });

  fillLargeTables({ project: project.id, unit: unit.id, lead: leads.items[0]?.id ?? '', message: message.id });
  const units = (await (await request.get(`${V1}/marketplace/units?pageSize=1`, { headers: broker })).json()) as { totalCount: number };
  expect(units.totalCount).toBe(SIZES.units + 1);

  const folder = mkdtempSync(join(tmpdir(), 'yallabroker-load-'));
  copyFileSync(join(import.meta.dirname, 'k6.js'), join(folder, 'k6.js'));
  writeFileSync(join(folder, 'data.json'), JSON.stringify({
    phone: PHONE,
    broker: broker.Authorization, developer: developer.Authorization, admin: admin.Authorization,
    login: { email: brokerOwner, password: PASSWORD },
    projectId: project.id, unitId: unit.id, conversationId: conversation.id,
  }));
  const k6 = spawnSync('docker', [
    'run', '--rm', '--volume', `${folder}:/load`, '--env', `API=${TEST_API.replace('localhost', 'host.docker.internal')}`,
    '--env', `RATE=${process.env.LOAD_RATE ?? '10'}`, 'grafana/k6:latest', 'run', '--quiet', '/load/k6.js',
  ], { encoding: 'utf8' });
  process.stdout.write(`${k6.stdout}\n${k6.stderr.slice(-6000)}\n${costliestQueries()}\nDetails: ${folder}\n`);
  expect(k6.status, 'every k6 limit holds').toBe(0);
});
