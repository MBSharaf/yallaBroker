import { http, HttpResponse } from 'msw';
import { File as SendableFile } from 'node:buffer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiPath, problem, startApiServer } from '../test/server';
import { sendDrawings } from './photoFiles';

const server = startApiServer();
// Node's File: fetch() cannot send the one of jsdom.
const pages = Array.from({ length: 6 }, (_, i) => ({ file: new SendableFile(['x'], `${i + 1}.jpg`, { type: 'image/jpeg' }) as unknown as File, width: 10, height: 10, text: '' }));
const calls: string[] = [];
const send = () => sendDrawings('p-1', 'palm.pdf', pages, vi.fn());

describe('sending the pages of a PDF', () => {
  beforeEach(() => {
    calls.length = 0;
    server.use(
      http.post(apiPath('/developer/projects/p-1/drawings'), () => HttpResponse.json({ jobId: 'j-1', pages: pages.map((_, i) => ({ pageId: `g-${i + 1}`, number: i + 1, upload: { uploadUrl: apiPath(`/upload/${i + 1}`), method: 'PUT', requiredHeaders: {} } })) })),
      http.put(apiPath('/upload/:number'), ({ params }) => { calls.push(`page ${String(params.number)}`); return new HttpResponse(null, { status: 200 }); }),
      http.post(apiPath('/developer/drawings/j-1/finish'), () => { calls.push('finish'); return new HttpResponse(null, { status: 204 }); }),
      http.delete(apiPath('/developer/drawings/j-1'), () => { calls.push('remove'); return new HttpResponse(null, { status: 204 }); }),
    );
  });

  it('sends every page once, then says that all are there', async () => {
    await send();
    expect(calls).toHaveLength(7);
    expect(calls.at(-1)).toBe('finish');
  });

  it('stops at the first page that fails and takes back what was started', async () => {
    server.use(http.put(apiPath('/upload/:number'), async ({ params }) => {
      calls.push(`page ${String(params.number)}`);
      if (params.number !== '1') await new Promise((resolve) => { setTimeout(resolve, 50); });
      return new HttpResponse(null, { status: params.number === '1' ? 403 : 200 });
    }));
    await expect(send()).rejects.toMatchObject({ code: 'STORAGE_REJECTED', status: 403 });
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect([...calls].sort()).toEqual(['page 1', 'page 2', 'page 3', 'remove']);
  });

  it('tells that the connection failed, not that the PDF is damaged', async () => {
    server.use(http.put(apiPath('/upload/:number'), () => HttpResponse.error()));
    await expect(send()).rejects.toMatchObject({ name: 'ApiError', code: 'NETWORK' });
    expect(calls).toEqual(['remove']);
  });

  it('takes it back when the end fails, and tells the first problem even when that fails too', async () => {
    server.use(
      http.post(apiPath('/developer/drawings/j-1/finish'), () => problem(409, 'DRAWINGS_NOT_UPLOADED')),
      http.delete(apiPath('/developer/drawings/j-1'), () => { calls.push('remove'); return problem(500, 'SERVER_ERROR'); }),
    );
    await expect(send()).rejects.toMatchObject({ code: 'DRAWINGS_NOT_UPLOADED' });
    expect(calls.at(-1)).toBe('remove');
  });
});
