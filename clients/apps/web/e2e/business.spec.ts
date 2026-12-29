import type { Page } from '@playwright/test';
import { expect, test } from '../../../e2e/test';
import { approvedCompany, bearer, checkPages, PASSWORD, signIn, signInAdmin, V1 } from './api';
import { LOCALES } from './viewports';

/**
 * Scenarios 3 to 8 and 11 (docs/06-rtm.md) with two real companies and the platform admin, against
 * the real API and database that `e2e/test-api.ts` starts.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });

const tag = Date.now().toString(36);
const developer = `Marassi ${tag}`;
const brokerage = `Coldwell ${tag}`;
const developerOwner = `biz.dev.${tag}@example.com`;
const brokerOwner = `biz.brk.${tag}@example.com`;
const project = `Lagoon ${tag}`;
const customer = `Karim ${tag}`;
let developerId = '';
let projectId = '';
let unitId = '';
let broker: Page;
let owner: Page;

test.beforeAll(async ({ request, browser }) => {
  test.setTimeout(120_000);
  developerId = await approvedCompany(request, 1, developer, developerOwner, 'EG', 'DEV_GROWTH');
  await approvedCompany(request, 2, brokerage, brokerOwner, 'EG', 'BRK_BUSINESS');

  const headers = await bearer(request, developerOwner, PASSWORD);
  const created = await request.post(`${V1}/developer/projects`, {
    headers, data: { name: project, type: 1, city: 'Matrouh', district: 'North Coast', downPaymentPercent: 10, installmentYears: 8 },
  });
  expect(created.status()).toBe(201);
  projectId = ((await created.json()) as { id: string }).id;
  const unit = await request.post(`${V1}/developer/units`, {
    headers, data: { projectId, code: 'LG-1', type: 1, areaSqm: 140, price: 9_000_000 },
  });
  expect(unit.status()).toBe(201);
  unitId = ((await unit.json()) as { id: string }).id;
  const published = await request.post(`${V1}/developer/projects/${projectId}/status`, { headers, data: { status: 2 } });
  expect(published.ok()).toBe(true);

  broker = await (await browser.newContext()).newPage();
  owner = await (await browser.newContext()).newPage();
  await signIn(broker, brokerOwner);
  await signIn(owner, developerOwner);
  await expect(broker).toHaveURL(/\/portal\/brokerage$/);
  await expect(owner).toHaveURL(/\/portal\/overview$/);
});

test('SC-03 and SC-04: a broker finds the project, saves it, follows the developer and hears of a new price', async ({ request }) => {
  await broker.goto(`/portal/marketplace/projects/${projectId}`);
  await expect(broker.getByRole('heading', { name: project }).first()).toBeVisible();
  await expect(broker.getByText('LG-1').first()).toBeVisible();
  // The heart and the follow button answer before the server does, and a page that is left drops its requests.
  const saved = broker.waitForResponse((response) => response.url().includes('/marketplace/saved') && response.request().method() === 'POST');
  await broker.getByRole('main').getByRole('button', { name: `Save: ${project}` }).click();
  expect((await saved).ok()).toBe(true);
  await expect(broker.getByRole('button', { name: `Remove from saved: ${project}` })).toBeVisible();

  await broker.goto(`/portal/marketplace/developers/${developerId}`);
  const followed = broker.waitForResponse((response) => response.url().includes('/marketplace/follows/') && response.request().method() === 'POST');
  await broker.getByRole('button', { name: 'Follow', exact: true }).click();
  expect((await followed).ok()).toBe(true);
  await expect(broker.getByRole('button', { name: /Following|Unfollow/ })).toBeVisible();
  await broker.goto('/portal/saved');
  await expect(broker.getByText(project).first()).toBeVisible();

  const headers = await bearer(request, developerOwner, PASSWORD);
  const unit = (await (await request.get(`${V1}/developer/units/${unitId}`, { headers })).json()) as { rowVersion: string };
  const changed = await request.patch(`${V1}/developer/units/${unitId}/price`, { headers, data: { price: 9_400_000, rowVersion: unit.rowVersion } });
  expect(changed.ok()).toBe(true);
  await expect(async () => {
    await broker.goto('/notifications');
    await expect(broker.getByText(new RegExp(`${project}|LG-1`)).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 40_000 });
});

test('SC-05: the AI answers, then an employee takes over under their own name', async () => {
  await broker.goto('/portal/chat');
  await broker.getByRole('main').getByRole('button', { name: 'New chat' }).click();
  await broker.getByRole('combobox', { name: 'Select an approved developer' }).selectOption({ label: `${developer} (1)` });
  await broker.getByRole('button', { name: 'Start conversation' }).click();
  await broker.waitForURL(/\/portal\/chat\/[0-9a-f-]+$/);
  await broker.getByPlaceholder('Type a message…').fill('Which units are open?');
  await broker.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(broker.getByText('Which units are open?').filter({ visible: true }).first()).toBeVisible();

  await owner.goto(new URL(broker.url()).pathname);
  await expect(owner.getByText('Which units are open?').filter({ visible: true }).first()).toBeVisible();
  // The server refuses a take-over in the same moment as the AI saves its answer, so the answer comes first.
  await expect(owner.getByText(/^From live authorized inventory/).last()).toBeVisible({ timeout: 15_000 });
  await owner.getByRole('button', { name: 'Take over the chat' }).first().click();
  await owner.getByRole('dialog', { name: 'You are joining this chat' }).getByRole('button', { name: 'Join the chat' }).click();
  await owner.getByPlaceholder('Type a message…').fill('This is Owner, I can help you.');
  await owner.getByRole('button', { name: 'Send', exact: true }).click();
  // The broker sees it without reloading.
  await expect(broker.getByText('This is Owner, I can help you.').filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
});

test('SC-06: a client is registered with a receipt and the developer accepts', async () => {
  await broker.goto(`/portal/marketplace/projects/${projectId}`);
  await broker.getByRole('button', { name: 'Register a client' }).first().click();
  const form = broker.getByRole('dialog');
  // Both lists load first: the browser refuses a form whose chosen option is not there yet.
  await expect(form.getByLabel(/^Developer/)).not.toHaveValue('');
  await expect(form.getByLabel(/^Project/)).not.toHaveValue('');
  await form.getByLabel(/Client name/).fill(customer);
  await form.getByLabel(/Client phone/).fill('+201001234567');
  await form.getByRole('button', { name: 'Register now' }).click();
  await expect(broker.getByRole('dialog', { name: 'The client is registered' })).toBeVisible();

  await owner.goto('/portal/crm/leads');
  await owner.getByText(customer).first().click();
  await owner.getByRole('button', { name: 'Accept' }).click();
  await expect(owner.getByText('Accepted', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await broker.goto('/portal/pipeline');
  await broker.getByText(customer).first().click();
  await expect(broker.getByText('Accepted', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test('SC-07: the lead becomes a deal, moves on, and the broker sees it sold', async () => {
  await owner.goto('/portal/crm/leads');
  await owner.getByText(customer).first().click();
  await owner.getByRole('button', { name: 'Turn into a deal' }).click();
  const dialog = owner.getByRole('dialog', { name: 'Turn into a deal' });
  await dialog.locator('input[type=number]').fill('9400000');
  await dialog.getByRole('button', { name: 'Create the deal' }).click();
  await expect(dialog).toBeHidden();

  await owner.goto('/portal/crm/deals');
  await owner.getByText(customer).first().click();
  for (const stage of ['Reserved', 'Sold']) {
    await owner.getByRole('combobox', { name: 'Deal stage' }).selectOption({ label: stage });
    await owner.getByRole('button', { name: 'Save the stage' }).click();
    await expect(owner.getByRole('button', { name: 'Save the stage' })).toBeDisabled();
    await expect(owner.getByText(stage, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  }
  await broker.goto('/portal/pipeline');
  await broker.getByRole('button', { name: /^Deals/ }).or(broker.getByRole('tab', { name: /^Deals/ })).first().click();
  await broker.getByText(customer).first().click();
  await expect(broker.getByText('Sold', { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test('SC-08: a commission follows the rule and is paid in two parts', async () => {
  await owner.goto('/portal/commissions');
  await owner.getByRole('button', { name: 'New commission plan' }).click();
  const plan = owner.getByRole('dialog', { name: 'New commission plan' });
  await plan.getByLabel(/Plan Name/).fill(`Plan ${tag}`);
  await plan.getByRole('button', { name: 'Save Plan' }).click();
  await expect(plan).toBeHidden();
  await owner.getByRole('tab', { name: 'Commission rates' }).click();
  await owner.getByText(`Plan ${tag}`).first().click();
  await owner.getByRole('button', { name: 'Add a rate' }).click();
  const rule = owner.getByRole('dialog', { name: 'Add a rate' });
  await rule.getByLabel(/Name of the rate/).fill('Two percent');
  await rule.getByLabel('Project', { exact: true }).selectOption({ label: project });
  await rule.getByLabel(/^Rate \(%\)/).fill('2');
  await rule.getByRole('button', { name: 'Add the rate' }).click();
  await expect(rule).toBeHidden();

  await owner.getByRole('button', { name: 'Record a commission' }).click();
  const record = owner.getByRole('dialog', { name: 'Record a commission' });
  await record.getByLabel(/^Deal/).selectOption({ index: 1 });
  await record.getByRole('button', { name: 'Record the commission' }).click();
  await expect(record).toBeHidden();
  await owner.reload();
  await owner.getByText(new RegExp(`${customer}|${project}`)).first().click();
  // 2% of 9,400,000.
  await expect(owner.getByText(/188,000/).first()).toBeVisible();
  const eligible = owner.getByRole('button', { name: 'Mark as due' });
  if (await eligible.isVisible()) await eligible.click();
  await owner.getByRole('button', { name: 'Approve it' }).click();
  for (const [amount, status] of [['88000', 'Partly paid'], ['100000', 'Paid in full']] as const) {
    await owner.getByRole('button', { name: 'Record a payment' }).click();
    const payout = owner.getByRole('dialog', { name: 'Record a payment' });
    await payout.locator('input[type=number]').fill(amount);
    await payout.getByLabel(/Receipt \/ Transfer Ref/).fill(`WIRE-${amount}`);
    await payout.getByRole('button', { name: 'Save the payment' }).click();
    await expect(payout).toBeHidden();
    await expect(owner.getByText(status, { exact: true }).filter({ visible: true }).first()).toBeVisible();
  }
});

test('SC-11: the admin opens a community, announces to everyone, and the audit log shows it', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  await signInAdmin(admin);
  await admin.waitForURL(/\/admin$/);
  await admin.goto('/admin/communities');
  const form = admin.locator('main form');
  await form.getByLabel('Slug (URL key)').fill(`coast-${tag}`);
  await form.getByLabel('English Name').fill(`Coast ${tag}`);
  await form.getByLabel('Arabic Name').fill(`الساحل ${tag}`);
  await form.locator('button[type=submit]').click();
  await expect(admin.getByText(`Coast ${tag}`).first()).toBeVisible();
  await broker.goto('/portal/communities');
  await expect(broker.getByText(`Coast ${tag}`).first()).toBeVisible();

  await admin.goto('/admin/moderation');
  await admin.getByRole('button', { name: 'Platform announcements' }).click();
  await admin.getByLabel('Title (English)').fill(`Maintenance ${tag}`);
  await admin.getByLabel('Title (Arabic)').fill('صيانة');
  await admin.getByLabel('Message (English)').fill('Tonight at 2.');
  await admin.getByLabel('Message (Arabic)').fill('الليلة الساعة ٢.');
  await admin.locator('main form button[type=submit]').last().click();
  await expect(admin.getByText(`Maintenance ${tag}`).first()).toBeVisible();
  await admin.goto('/admin/system');
  await expect(admin.getByText('Published platform news').first()).toBeVisible();
});

// Last, so that the pages show what the scenarios above made.
for (const locale of LOCALES) {
  test(`every page of the developer, the broker and the admin has a sound layout in ${locale}`, async ({ request, browser }, info) => {
    test.setTimeout(400_000);
    const headers = await bearer(request, developerOwner, PASSWORD);
    const firstId = async (path: string) => {
      const { items } = (await (await request.get(`${V1}${path}`, { headers })).json()) as { items: { id: string }[] };
      return items[0]?.id;
    };
    const [conversation, lead, deal] = await Promise.all([firstId('/chat/conversations'), firstId('/crm/leads'), firstId('/crm/deals')]);
    const open = async (login: (page: Page) => Promise<void>, home: RegExp, paths: string[]) => {
      const page = await (await browser.newContext()).newPage();
      await login(page);
      await expect(page).toHaveURL(home, { timeout: 30_000 });
      await checkPages(page, paths, locale, (name) => info.outputPath(name));
    };
    await Promise.all([
      open((page) => signIn(page, developerOwner), /overview$/, [
        '/portal/posts', '/portal/offers', '/portal/developer-communities', '/portal/ads', '/portal/ads/new', '/portal/support', '/portal/chat/dashboard', '/portal/chat/agent-settings', `/portal/chat/${conversation}`,
        '/portal/crm/leads', `/portal/crm/leads/${lead}`, '/portal/crm/deals', `/portal/crm/deals/${deal}`,
      ]),
      open((page) => signIn(page, developerOwner), /overview$/, [
        '/portal/commissions', '/portal/knowledge', '/portal/reports', '/portal/billing', '/notifications', '/account/security',
        '/billing/success', '/billing/failed',
        '/portal/holds', '/portal/targets', '/portal/log', '/portal/price-approvals', '/portal/commissions/statement',
      ]),
      open((page) => signIn(page, brokerOwner), /brokerage$/, [
        '/portal/brokerage', '/portal/brokerage/profile', '/portal/marketplace', `/portal/marketplace/units/${unitId}`, '/portal/marketplace/projects', '/portal/marketplace/developers', '/portal/marketplace/offers', `/portal/marketplace/projects/${projectId}`,
        `/portal/marketplace/developers/${developerId}`, '/portal/communities', '/portal/saved', '/portal/chat', '/portal/pipeline',
        '/portal/commissions', '/portal/reports', '/portal/billing', '/portal/holds', '/portal/targets', '/portal/log', '/portal/commissions/statement', `/portal/marketplace/units/${unitId}/offer`,
      ]),
      open(signInAdmin, /admin$/, [`/admin/companies/${developerId}`, '/admin/communities', '/admin/campaigns', '/admin/moderation', '/admin/staff', '/admin/system', '/admin/support', '/admin/subscriptions', '/admin/prices', '/admin/discounts']),
    ]);
  });
}
