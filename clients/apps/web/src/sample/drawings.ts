import { DrawingPageStatus, type DrawingJob, type DrawingPlan, type MasterPlan, type NewDrawingPage, type ProjectDrawings, type Unit, type UnitDrawing } from '@yallabroker/core';
import example from '../../../../../docs/n8n-drawings/result.example.json';
import { done, json, problem } from './respond';
import { uploads } from './uploads';

const WIDTH = 880;
const HEIGHT = 1100;
const item = example.items[0] as unknown as DrawingPlan & { box: number[]; bedrooms: number };
const { box, rooms, doors, windows } = item;

/** Our own line drawing of the example, in place of a page from a developer's PDF. */
const page = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="#fff"/>${rooms
  .map(({ box: [x1 = 0, y1 = 0, x2 = 0, y2 = 0], points, label, dimensionsM }) => {
    const corners = (points ?? [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]).map(([x = 0, y = 0]) => `${(x * WIDTH) / 1000},${(y * HEIGHT) / 1000}`).join(' ');
    const [x, y] = [((x1 + x2) * WIDTH) / 2000, ((y1 + y2) * HEIGHT) / 2000];
    return `<polygon points="${corners}" fill="#f4f4f1" stroke="#444" stroke-width="7"/><text x="${x}" y="${y}" font-family="Arial" font-size="13" text-anchor="middle">${(label ?? '').replace('&', '&amp;')}<tspan x="${x}" dy="16">${(dimensionsM ?? []).join(' x ')} m</tspan></text>`;
  })
  .join('')}</svg>`)}`;

const BUILDINGS: Record<string, [number, number]> = { A: [260, 330], B: [520, 260], C: [750, 420], D: [420, 660] };
const map = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="100%" height="100%" fill="#e4eddc"/><path d="M0 460C300 380 520 560 760 500S1100 380 1200 440" stroke="#d9d4c8" stroke-width="70" fill="none"/><ellipse cx="870" cy="640" rx="120" ry="60" fill="#a9dcd0"/>${Object.entries(BUILDINGS)
  .map(([name, [x, y]]) => `<rect x="${x * 1.2 - 75}" y="${y * 0.8 - 50}" width="150" height="100" rx="8" fill="#fff" stroke="#23262e" stroke-width="4"/><text x="${x * 1.2}" y="${y * 0.8 + 36}" font-family="Arial" font-size="30" font-weight="700" text-anchor="middle">${name}</text>`)
  .join('')}</svg>`)}`;

export const sampleDrawing = (unit: Pick<Unit, 'bedrooms'>): UnitDrawing | null =>
  unit.bedrooms === item.bedrooms ? { url: page, width: WIDTH, height: HEIGHT, box, plan: { rooms, doors, windows } } : null;

export const sampleMasterPlan = (unit: Pick<Unit, 'extras'>): MasterPlan => {
  const [x = null, y = null] = BUILDINGS[unit.extras?.building ?? ''] ?? [];
  return { url: map, width: 1200, height: 800, x, y };
};

const jobs = new Map<string, DrawingJob[]>();
const started = new Map<string, { projectId: string; job: DrawingJob }>();
const jobsOf = (projectId: string) => {
  if (!jobs.has(projectId)) jobs.set(projectId, [{ jobId: `d-${projectId}`, fileName: 'palm-crest-drawings.pdf', createdAtUtc: new Date().toISOString(), pages: [page, map].map((url, i) => ({ id: `d-${projectId}-${i}`, number: i + 1, status: DrawingPageStatus.Read, url, kinds: [i === 0 ? 'unit_plan' : 'master_plan'], error: null })) }]);
  return jobs.get(projectId) ?? [];
};

function overview(projectId: string, all: Unit[]): ProjectDrawings {
  const units = all.filter((unit) => unit.projectId === projectId);
  const models = new Map<string, ProjectDrawings['models'][number]>();
  for (const unit of units) {
    const code = unit.extras?.modelCode ?? null;
    const key = code ?? `${unit.bedrooms}-${unit.areaSqm}`;
    const model = models.get(key) ?? { code, bedrooms: unit.bedrooms, areaSqm: unit.areaSqm, units: 0, drawing: jobsOf(projectId).length > 0 ? sampleDrawing(unit) : null };
    models.set(key, { ...model, units: model.units + 1 });
  }
  const list = [...models.values()];
  return { canRead: true, units: units.length, unitsWithPlan: list.reduce((sum, model) => sum + (model.drawing ? model.units : 0), 0), jobs: jobsOf(projectId), models: list };
}

/** The PDF of a project. Pages stay in the browser and wait, because nobody reads them in the demo. */
export function handleSampleDrawings(method: string, path: string, body: Record<string, unknown>, units: Unit[]) {
  const project = /^\/developer\/projects\/([^/]+)\/drawings$/.exec(path)?.[1];
  if (project && method === 'GET') return json(overview(project, units));
  if (project && method === 'POST') {
    const jobId = `d-${Date.now()}`;
    const pages = (body.pages as NewDrawingPage[]).map(({ number }) => ({ pageId: `${jobId}-${number}`, number, upload: { uploadUrl: `/api/v1/upload/${jobId}-${number}`, method: 'PUT', requiredHeaders: {} } }));
    started.set(jobId, { projectId: project, job: { jobId, fileName: String(body.fileName), createdAtUtc: new Date().toISOString(), pages: pages.map(({ pageId, number }) => ({ id: pageId, number, status: DrawingPageStatus.Read, url: '', kinds: ['other'], error: null })) } });
    return json({ jobId, pages });
  }
  const [, jobId = '', action] = /^\/developer\/drawings\/([^/]+)(?:\/(finish|retry))?$/.exec(path) ?? [];
  if (!jobId) return undefined;
  const ready = started.get(jobId);
  if (action === 'finish' && ready) {
    for (const drawn of ready.job.pages) drawn.url = uploads.get(drawn.id) ?? '';
    jobs.set(ready.projectId, [ready.job, ...jobsOf(ready.projectId).filter(({ fileName }) => fileName !== ready.job.fileName)]);
    return done();
  }
  if (action === 'retry') return done();
  if (method === 'DELETE') {
    for (const [projectId, list] of jobs) jobs.set(projectId, list.filter((job) => job.jobId !== jobId));
    return done();
  }
  return problem(404, 'DRAWINGS_NOT_FOUND');
}
