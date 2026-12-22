/* global __ENV, __VU, __ITER */
import { check, sleep } from 'k6';
import http from 'k6/http';
import { Counter, Trend } from 'k6/metrics';
import { WebSocket } from 'k6/websockets';

const data = JSON.parse(open('/load/data.json'));
const API = __ENV.API;
const V1 = `${API}/api/v1`;
const broker = { headers: { ...data.phone, Authorization: data.broker } };
const developer = { headers: { ...data.phone, Authorization: data.developer } };
const admin = { headers: { ...data.phone, Authorization: data.admin } };
const jsonBody = (caller) => ({ headers: { ...caller.headers, 'Content-Type': 'application/json' } });

const delivery = new Trend('chat_delivery', true);
const joined = new Counter('chat_joined');

const words = ['LT-4', 'Lagoon', 'Cairo', 'LT-31415', 'nothing-like-this'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** The pages people open most, on tables with tens of thousands of rows. The name is what the report shows. */
const READS = {
  'marketplace overview': () => [`${V1}/marketplace/overview`, broker],
  'project search': () => [`${V1}/marketplace/projects?search=${pick(words)}&page=1&pageSize=20`, broker],
  'unit search - first page': () => [`${V1}/marketplace/units?search=${pick(words)}&page=1&pageSize=20`, broker],
  'unit search - filters': () => [`${V1}/marketplace/units?minPrice=2000000&maxPrice=6000000&bedrooms=3&sortBy=price_asc&page=${1 + Math.floor(Math.random() * 20)}&pageSize=20`, broker],
  'unit search - last page': () => [`${V1}/marketplace/units?page=2500&pageSize=20`, broker],
  'project details': () => [`${V1}/marketplace/projects/${data.projectId}`, broker],
  'developer units': () => [`${V1}/developer/units?page=${1 + Math.floor(Math.random() * 500)}&pageSize=50`, developer],
  'developer overview': () => [`${V1}/developer/overview`, developer],
  'unit history': () => [`${V1}/developer/units/${data.unitId}/history`, developer],
  'leads of the developer': () => [`${V1}/crm/leads?page=1&pageSize=20`, developer],
  'lead search': () => [`${V1}/crm/leads?search=Customer%20${Math.floor(Math.random() * 50000)}&page=1&pageSize=20`, broker],
  'pipeline': () => [`${V1}/crm/pipeline`, broker],
  'chat list': () => [`${V1}/chat/conversations?page=1&pageSize=20`, developer],
  'chat messages': () => [`${V1}/chat/conversations/${data.conversationId}/messages`, broker],
  'admin overview': () => [`${V1}/admin/analytics/overview`, admin],
  'public prices': () => [`${V1}/billing/pricing`, { headers: {} }],
};
const names = Object.keys(READS);

const SECONDS = 40;
/** Reads per second. 0 measures every page alone, one request at a time. */
const RATE = Number(__ENV.RATE || 10);
const LISTENERS = 500;
const thresholds = { checks: ['rate==1'], http_req_failed: ['rate==0'] };
if (RATE > 0) {
  thresholds.chat_delivery = ['p(95)<1000'];
  thresholds.chat_joined = [`count==${LISTENERS}`];
  thresholds['http_req_duration{name:send a message}'] = ['p(95)<500'];
  thresholds['http_req_duration{name:sign in}'] = ['p(95)<500'];
  thresholds['http_req_duration{name:upload 1000 prices}'] = ['p(95)<3000'];
}
// docs/04-prd.md: NFR-01 for ordinary pages, NFR-02 for searching a marketplace of 50,000 units.
const isSearch = (name) => name.startsWith('unit search') || name === 'project search' || name === 'marketplace overview';
for (const name of names) thresholds[`http_req_duration{name:${name}}`] = [`p(95)<${isSearch(name) ? 400 : 300}`];

export const options = {
  thresholds,
  summaryTrendStats: ['count', 'med', 'p(95)', 'p(99)', 'max'],
  scenarios: RATE === 0 ? { alone: { executor: 'per-vu-iterations', exec: 'read', vus: 1, iterations: names.length * 5, maxDuration: '3m' } } : {
    listen: { executor: 'per-vu-iterations', exec: 'listen', vus: LISTENERS, iterations: 1, maxDuration: `${SECONDS + 20}s` },
    read: { executor: 'constant-arrival-rate', exec: 'read', rate: RATE, duration: `${SECONDS}s`, startTime: '8s', preAllocatedVUs: 50, maxVUs: 300 },
    write: { executor: 'constant-arrival-rate', exec: 'write', rate: 2, duration: `${SECONDS}s`, startTime: '8s', preAllocatedVUs: 10, maxVUs: 40 },
    signIn: { executor: 'constant-arrival-rate', exec: 'signIn', rate: 2, duration: `${SECONDS}s`, startTime: '8s', preAllocatedVUs: 10, maxVUs: 40 },
    upload: { executor: 'constant-arrival-rate', exec: 'upload', rate: 1, timeUnit: '4s', duration: `${SECONDS}s`, startTime: '8s', preAllocatedVUs: 4, maxVUs: 10 },
  },
};

const ok = (response) => {
  const good = check(response, { 'answered without an error': (r) => r.status >= 200 && r.status < 300 });
  if (!good) console.warn(`${response.request.method} ${response.url.split('?')[0]} -> ${response.status} ${response.error || String(response.body).slice(0, 200)}`);
};

export function read() {
  const name = names[(__ITER + __VU) % names.length];
  const [url, params] = READS[name]();
  ok(http.get(url, { ...params, tags: { name } }));
}

export function write() {
  ok(http.post(
    `${V1}/chat/conversations/${data.conversationId}/messages`,
    JSON.stringify({ messageType: 1, textContent: `sent:${Date.now()}` }),
    { ...jsonBody(broker), tags: { name: 'send a message' } },
  ));
}

export function signIn() {
  ok(http.post(`${V1}/auth/login`, JSON.stringify(data.login), { ...jsonBody(broker), tags: { name: 'sign in' } }));
}

const sheet = `code,price,area\n${Array.from({ length: 1000 }, (_, i) => `UP-${i},${1500000 + i},${80 + (i % 90)}`).join('\n')}`;

export function upload() {
  ok(http.post(
    `${V1}/developer/projects/${data.projectId}/price-sheet-imports`,
    { file: http.file(sheet, 'prices.csv', 'text/csv') },
    { ...developer, tags: { name: 'upload 1000 prices' } },
  ));
}

/** One person with the chat open. SignalR's JSON protocol ends every frame with 0x1E. */
export function listen() {
  const end = '\u001e';
  // Not all in the same instant: the network would refuse them before they reach the API.
  sleep(Math.random() * 5);
  const socket = new WebSocket(`${API.replace('http', 'ws')}/hubs/chat`, null, { headers: { Authorization: data.developer } });
  socket.onopen = () => {
    socket.send(`{"protocol":"json","version":1}${end}`);
    setTimeout(() => socket.close(), (SECONDS + 12) * 1000);
  };
  const opened = Date.now();
  socket.onerror = ({ error }) => console.warn(`chat connection after ${Date.now() - opened} ms: ${error}`);
  socket.onmessage = ({ data: frames }) => {
    for (const frame of frames.split(end).filter(Boolean)) {
      const message = JSON.parse(frame);
      if (message.type === undefined) {
        socket.send(`${JSON.stringify({ type: 1, invocationId: '1', target: 'JoinConversation', arguments: [data.conversationId] })}${end}`);
      } else if (message.type === 3) {
        if (message.error) console.warn(`JoinConversation -> ${message.error}`);
        else joined.add(1);
      } else if (message.type === 7) {
        console.warn(`The server closed a chat connection: ${message.error || 'no reason'}`);
      } else if (message.target === 'MessageReceived') {
        const sent = /^sent:(\d+)$/.exec(message.arguments[0].textContent || '');
        if (sent) delivery.add(Date.now() - Number(sent[1]));
      }
    }
  };
}

export function handleSummary(summary) {
  const pad = (text, width) => String(text).padEnd(width);
  const row = (name, metric) => {
    const v = metric.values;
    const passed = Object.values(metric.thresholds || {}).every((t) => t.ok);
    return `${pad(name, 28)}${pad(v.count, 8)}${['med', 'p(95)', 'p(99)', 'max'].map((k) => pad(Math.round(v[k]), 8)).join('')}${passed ? 'ok' : 'SLOW'}`;
  };
  const lines = [`${pad('milliseconds', 28)}${pad('count', 8)}${pad('median', 8)}${pad('p95', 8)}${pad('p99', 8)}max`];
  for (const [key, metric] of Object.entries(summary.metrics)) {
    const name = /^http_req_duration\{name:(.*)\}$/.exec(key);
    if (name) lines.push(row(name[1], metric));
  }
  if (RATE > 0) lines.push(row('chat message arrives', summary.metrics.chat_delivery));
  const value = (name, field) => (summary.metrics[name] ? summary.metrics[name].values[field] : 0);
  lines.push(`requests ${value('http_reqs', 'count')}, failed ${(value('http_req_failed', 'rate') * 100).toFixed(2)}%, skipped by k6 ${value('dropped_iterations', 'count')}, open chats ${value('chat_joined', 'count')}`);
  return { stdout: `${lines.join('\n')}\n`, '/load/summary.json': JSON.stringify(summary, null, 2) };
}
