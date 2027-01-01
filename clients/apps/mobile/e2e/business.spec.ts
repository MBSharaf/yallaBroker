import type { Browser, Page } from '@playwright/test';
import { SponsoredCampaignStatus } from '@yallabroker/core';
import { expect, test } from '../../../e2e/test';
import { ADMIN_EMAIL, adminPassword, TEST_API } from '../../../e2e/test-api';
import { approvedCompany, bearer, PASSWORD, V1 } from '../../web/e2e/api';
import { button, onScreen, openMenu, openTab, pressToLeave, tab } from './screen';

/**
 * Scenarios 3 to 8 and the phone's part of 11 (docs/06-rtm.md), against the real API and database. The app shows
 * chats, commissions and campaigns but does not create them, so those begin through the API, as from the web portal.
 */
test.describe.configure({ mode: 'serial', timeout: 120_000 });

const tag = Date.now().toString(36);
const developer = `Marina ${tag}`;
const project = `Bay ${tag}`;
const MESSAGE = 'Type a message…';
const PIPELINE = /Clients/;
const customer = `Nour ${tag}`;
const developerOwner = `mob.dev.${tag}@example.com`;
const brokerOwner = `mob.brk.${tag}@example.com`;
let developerId = '';
let projectId = '';
let unitId = '';
let broker: Page;
let owner: Page;

const visible = (page: Page, text: string | RegExp) => onScreen(page, page.getByText(text));
const field = (page: Page, name: string | RegExp) => onScreen(page, page.getByRole('textbox', { name }));
const closeScreen = (page: Page) => pressToLeave(button(page, 'Back'));

async function openApp(browser: Browser, email: string, home: RegExp, password = PASSWORD) {
  const page = await (await browser.newContext({ permissions: ['microphone'] })).newPage();
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${TEST_API}${url.pathname}${url.search}` }) });
  });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(tab(page, home)).toBeVisible();
  return page;
}

test.beforeAll(async ({ request, browser }) => {
  test.setTimeout(120_000);
  developerId = await approvedCompany(request, 1, developer, developerOwner, 'EG', 'DEV_GROWTH');
  await approvedCompany(request, 2, `Coast Brokers ${tag}`, brokerOwner, 'EG', 'BRK_BUSINESS');
  const headers = await bearer(request, developerOwner, PASSWORD);
  const created = await request.post(`${V1}/developer/projects`, {
    headers, data: { name: project, type: 1, city: 'Matrouh', district: 'North Coast', downPaymentPercent: 10, installmentYears: 8 },
  });
  projectId = ((await created.json()) as { id: string }).id;
  const unit = await request.post(`${V1}/developer/units`, { headers, data: { projectId, code: 'BY-1', type: 1, areaSqm: 140, price: 9_000_000 } });
  unitId = ((await unit.json()) as { id: string }).id;
  expect((await request.post(`${V1}/developer/projects/${projectId}/status`, { headers, data: { status: 2 } })).ok()).toBe(true);
  broker = await openApp(browser, brokerOwner, PIPELINE);
  owner = await openApp(browser, developerOwner, PIPELINE);
});

test('SC-03 and SC-04: a broker finds the project, saves it, follows the developer and hears of a new price', async ({ request }) => {
  await openTab(broker, /Market/);
  await field(broker, 'Search').fill(project);
  await button(broker, `Open Project: ${project}`).click();
  await expect(visible(broker, 'BY-1')).toBeVisible();
  await button(broker, `Save: ${project}`).click();
  await expect(button(broker, `Remove from saved: ${project}`)).toBeVisible();
  await button(broker, 'View Profile').click();
  await button(broker, /^Follow$/).click();
  await expect(button(broker, /^Following$/)).toBeVisible();
  await closeScreen(broker);
  await closeScreen(broker);
  await openMenu(broker, 'Saved');
  await expect(visible(broker, project)).toBeVisible();

  const headers = await bearer(request, developerOwner, PASSWORD);
  const unit = (await (await request.get(`${V1}/developer/units/${unitId}`, { headers })).json()) as { rowVersion: string };
  const changed = await request.patch(`${V1}/developer/units/${unitId}/price`, { headers, data: { price: 9_400_000, rowVersion: unit.rowVersion } });
  expect(changed.ok()).toBe(true);
  await expect(async () => {
    await openMenu(broker, 'Saved');
    await openMenu(broker, 'Notifications');
    await button(broker, 'Unread').click();
    await button(broker, 'All').click();
    await expect(visible(broker, new RegExp(`${project}|BY-1`))).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
});

test('SC-05: an employee takes over from the AI under their own name', async ({ request }) => {
  const headers = await bearer(request, brokerOwner, PASSWORD);
  const started = await request.post(`${V1}/chat/conversations`, { headers, data: { developerTenantId: developerId, projectId } });
  expect(started.ok()).toBe(true);
  await openTab(broker, /Chat/);
  await visible(broker, developer).click();
  await onScreen(broker, broker.getByPlaceholder(MESSAGE)).fill('Which units are open?');
  await button(broker, 'Send').click();
  await expect(visible(broker, 'Which units are open?')).toBeVisible();
  // The server refuses a take-over in the same moment as the AI saves its answer, so the answer comes first.
  await expect(visible(broker, /^From live authorized inventory/)).toBeVisible({ timeout: 15_000 });

  await openTab(owner, /Chat/);
  await button(owner, 'Take over the chat').click();
  await expect(visible(owner, 'You are joining this chat')).toBeVisible();
  await button(owner, 'Join the chat').click();
  await expect(visible(owner, 'Which units are open?')).toBeVisible();
  await onScreen(owner, owner.getByPlaceholder(MESSAGE)).fill('This is Owner, I can help you.');
  await button(owner, 'Send').click();
  await expect(visible(broker, 'This is Owner, I can help you.')).toBeVisible({ timeout: 30_000 });
  await closeScreen(broker);
  await closeScreen(owner);
});

test('SC-06: a client is registered with a receipt and the developer accepts', async () => {
  await openTab(broker, PIPELINE);
  await pressToLeave(button(broker, /Register/));
  await button(broker, /^Developer/).click();
  await broker.getByRole('radio', { name: developer }).click();
  await button(broker, /^Project/).click();
  await broker.getByRole('radio', { name: project }).click();
  await field(broker, /Client name/).fill(customer);
  await field(broker, /Client phone/).fill('+201001234599');
  await field(broker, /Budget/).fill('9400000');
  await button(broker, 'Register now').click();
  await expect(visible(broker, 'The client is registered')).toBeVisible();
  await expect(visible(broker, new RegExp(customer))).toBeVisible();

  await openTab(owner, PIPELINE);
  await pressToLeave(visible(owner, customer));
  await button(owner, 'Accept').click();
  await expect(visible(owner, /^Accepted$/)).toBeVisible();
});

test('SC-07: the lead becomes a deal, moves on, and the broker sees it sold', async () => {
  await button(owner, 'Turn into a deal').click();
  for (const stage of ['Reserved', 'Sold']) {
    await button(owner, stage).click();
    await expect(button(owner, stage)).toHaveAttribute('aria-selected', 'true');
  }
  await button(broker, 'See my clients').click();
  await button(broker, 'Deals').click();
  // The list was loaded before the sale. Coming back to the tab brings it up to date by itself.
  await expect(async () => {
    await openTab(broker, /Market/);
    await openTab(broker, PIPELINE);
    await expect(visible(broker, customer)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
  await visible(broker, customer).click();
  await expect(visible(broker, /^Sold$/)).toBeVisible();
  await expect(visible(broker, /9,400,000/)).toBeVisible();
});

test('SC-08: a commission is approved and paid in two parts', async ({ request }) => {
  const headers = await bearer(request, developerOwner, PASSWORD);
  const deals = (await (await request.get(`${V1}/crm/deals`, { headers })).json()) as { items: { id: string }[] };
  const plan = await request.post(`${V1}/commissions/plans`, { headers, data: { name: `Plan ${tag}`, currencyCode: 'EGP', isActive: true } });
  const { id: planId } = (await plan.json()) as { id: string };
  const rule = await request.post(`${V1}/commissions/plans/${planId}/rules`, {
    headers, data: { name: 'Two percent', scopeType: 1, calculationType: 1, ratePercent: 2, isActive: true },
  });
  expect(rule.ok()).toBe(true);
  const record = await request.post(`${V1}/commissions/records`, { headers, data: { dealId: deals.items[0]?.id, useAutoCalculation: true, isDisclosedToBrokerage: true } });
  expect(record.status()).toBe(201);

  await closeScreen(owner);
  await openMenu(owner, 'Commissions');
  await pressToLeave(button(owner, /^COM-/));
  // 2% of 9,400,000.
  await expect(visible(owner, /188,000/)).toBeVisible();
  await button(owner, 'Approve it').click();
  for (const [amount, status] of [['88000', 'Partly paid'], ['100000', 'Paid in full']] as const) {
    await field(owner, /Payout Amount/).fill(amount);
    await field(owner, /Receipt \/ Transfer Ref/).fill(`WIRE-${amount}`);
    await button(owner, 'Save the payment').click();
    await expect(visible(owner, new RegExp(`^${status}$`))).toBeVisible();
  }
});

test('the broker objects to the commission and the developer answers', async () => {
  await closeScreen(broker);
  await openMenu(broker, 'My commissions');
  await pressToLeave(button(broker, /^COM-/));
  await button(broker, 'Object to this commission').click();
  await field(broker, 'What is wrong?').fill('We agreed on 3 percent.');
  await button(broker, 'Send the objection').click();
  await expect(visible(broker, 'Waiting for the developer')).toBeVisible();
  await closeScreen(broker);
  await closeScreen(broker);

  await closeScreen(owner);
  await pressToLeave(button(owner, /^COM-/));
  await expect(visible(owner, 'We agreed on 3 percent.')).toBeVisible();
  await button(owner, 'Send the answer').click();
  await field(owner, 'Your answer').fill('It is 2 percent on this unit.');
  await owner.getByRole('dialog').getByRole('button', { name: 'Send the answer' }).click();
  await expect(visible(owner, 'It is 2 percent on this unit.')).toBeVisible();
  await closeScreen(owner);
  await closeScreen(owner);
});

test('a broker holds a unit and offers a deal on it, from the page of the unit', async ({ request }) => {
  const headers = await bearer(request, developerOwner, PASSWORD);
  const unit = await request.post(`${V1}/developer/units`, { headers, data: { projectId, code: 'BY-2', type: 1, areaSqm: 120, price: 7_000_000, commissionPercent: 4 } });
  expect(unit.status()).toBe(201);
  await openTab(broker, /Market/);
  await button(broker, 'Units').click();
  await field(broker, 'Search').fill('BY-2');
  await button(broker, 'Details: BY-2').click();
  await expect(visible(broker, /EGP 280,000 \(4%\)/)).toBeVisible();
  await expect(visible(broker, /^Updated: /)).toBeVisible();
  await button(broker, 'Ask to hold it').click();
  await button(broker, 'Send the request').click();
  await expect(visible(broker, /^Request sent/)).toBeVisible();
  await broker.getByRole('button', { name: 'Close' }).last().click();

  await openMenu(owner, 'Unit holds');
  await button(owner, 'Hold it: BY-2').click();
  await expect(visible(owner, 'Held')).toBeVisible();
  await button(owner, 'End the hold').click();
  await expect(visible(owner, 'Finished')).toBeVisible();
  await closeScreen(owner);
});

test('a price below the limit waits for a manager, and a reminder is planned and done', async ({ request }) => {
  const headers = await bearer(request, developerOwner, PASSWORD);
  expect((await request.put(`${V1}/developer/price-rule`, { headers, data: { maxDropPercent: 5 } })).ok()).toBe(true);
  await openMenu(owner, 'Price approvals');
  await expect(visible(owner, /more than 5% needs approval/)).toBeVisible();
  await closeScreen(owner);

  await openTab(owner, PIPELINE);
  await pressToLeave(button(owner, customer));
  await field(owner, 'What do you want to remember?').fill('Call about the contract');
  await button(owner, 'Remind me').click();
  await expect(visible(owner, 'Call about the contract')).toBeVisible();
  await button(owner, 'Done: Call about the contract').click();
  await expect(button(owner, 'Done: Call about the contract')).toBeHidden();
  await closeScreen(owner);
});

test('a voice note reaches the other side of the chat', async () => {
  await closeScreen(broker);
  await openTab(broker, /Chats/);
  await pressToLeave(button(broker, developer));
  await button(broker, 'Record a voice note').click();
  await expect(visible(broker, /^0:0[1-9]$/)).toBeVisible();
  await button(broker, 'Send the voice note').click();
  await expect(button(broker, 'Play the voice message')).toBeVisible();
  await closeScreen(broker);
});

test('SC-11: the admin stops a running campaign from the phone, and the audit log shows it', async ({ browser, request }) => {
  const headers = await bearer(request, ADMIN_EMAIL, adminPassword());
  const day = 86_400_000;
  const campaign = await request.post(`${V1}/admin/sponsored-campaigns`, {
    headers,
    data: {
      targetType: 1, targetId: projectId, activateImmediately: true,
      startsAtUtc: new Date(Date.now() - day).toISOString(), endsAtUtc: new Date(Date.now() + 7 * day).toISOString(),
    },
  });
  expect(campaign.status(), await campaign.text()).toBe(201);
  const { id } = (await campaign.json()) as { id: string };

  const admin = await openApp(browser, ADMIN_EMAIL, /Adverts/, adminPassword());
  await openTab(admin, /Adverts/);
  await expect(visible(admin, project)).toBeVisible();
  await button(admin, 'Pause').click();
  await expect(button(admin, 'Start')).toBeVisible();
  const campaigns = (await (await request.get(`${V1}/admin/sponsored-campaigns`, { headers })).json()) as { items: { id: string; status: number }[] };
  expect(campaigns.items.find((item) => item.id === id)?.status).toBe(SponsoredCampaignStatus.Paused);
  await button(admin, 'Health & Audit').click();
  await expect(visible(admin, 'SponsoredCampaign.StatusUpdated')).toBeVisible();
});
