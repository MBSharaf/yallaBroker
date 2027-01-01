import { ApiError, catalog, CatalogAssetOwnerKind, CatalogAssetRole, drawings, MAX_DRAWING_PAGES, resolveUrl, toUploadFile } from '@yallabroker/core';

const MAX_SIDE = 1600;
const QUALITY = 0.82;
/** WhatsApp shows no preview for a heavy photo. */
const LIGHT_ENOUGH = 400_000;

const toJpeg = (canvas: HTMLCanvasElement, name: string) =>
  new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/jpeg' })) : reject(new Error('The photo could not be saved.'))), 'image/jpeg', QUALITY);
  });

function canvasOf(width: number, height: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(width), height: Math.round(height) });
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw photos.');
  return { canvas, context };
}

/** Makes a photo from a phone or a camera light enough to open quickly. Keeps the original when it already is, or cannot be read. */
export async function lightPhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= LIGHT_ENOUGH || typeof createImageBitmap !== 'function') return file;
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  const { canvas, context } = canvasOf(picture.width * scale, picture.height * scale);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const light = await toJpeg(canvas, file.name.replace(/\.\w+$/, '.jpg'));
  return light.size < file.size ? light : file;
}

interface PdfPage {
  file: File;
  width: number;
  height: number;
  text: string;
}

/** Every page of a PDF as a picture, with the text that is written in it. The reader is loaded only when somebody chooses a PDF. */
export async function pagesOfPdf(file: File, { most, side, onProgress }: { most: number; side: number; onProgress?: (done: number, total: number) => void }): Promise<{ pages: PdfPage[]; total: number }> {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const pages: PdfPage[] = [];
    const count = Math.min(pdf.numPages, most);
    for (let number = 1; number <= count; number += 1) {
      onProgress?.(number, count);
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: side / Math.max(size.width, size.height) });
      const { canvas, context } = canvasOf(viewport.width, viewport.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const { items } = await page.getTextContent();
      const text = items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim();
      pages.push({ file: await toJpeg(canvas, `${file.name.replace(/\.pdf$/i, '')}-${number}.jpg`), width: canvas.width, height: canvas.height, text });
      page.cleanup();
    }
    return { pages, total: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

/** Adds photos to a project. */
export async function addProjectPhotos(projectId: string, files: File[], onProgress: (done: number, total: number) => void) {
  for (const [index, file] of files.entries()) {
    onProgress(index + 1, files.length);
    await catalog.uploadAsset(CatalogAssetOwnerKind.Project, projectId, CatalogAssetRole.GalleryImage, toUploadFile(await lightPhoto(file)));
  }
  return files.length;
}

/** Small letters on a drawing must stay readable. */
const DRAWING_SIDE = 2000;
const MAX_TEXT = 4000;
const TOGETHER = 3;

export type DrawingStep = { step: 'preparing' | 'sending'; done: number; total: number };

/** Sends every page of the PDF as a picture. The old pages of the same file stay until all new ones are there. */
export async function uploadDrawings(projectId: string, file: File, onStep: (step: DrawingStep) => void) {
  const { pages, total } = await pagesOfPdf(file, { most: MAX_DRAWING_PAGES, side: DRAWING_SIDE, onProgress: (done, count) => onStep({ step: 'preparing', done, total: count }) });
  await sendDrawings(projectId, file.name, pages, onStep);
  return { isCutShort: total > pages.length };
}

/** Sends the pages, a few at a time. When one of them fails, nothing half done stays in the project. */
export async function sendDrawings(projectId: string, fileName: string, pages: PdfPage[], onStep: (step: DrawingStep) => void) {
  const job = await drawings.start(projectId, fileName, pages.map((page, i) => ({ number: i + 1, width: page.width, height: page.height, sizeBytes: page.file.size, text: page.text.slice(0, MAX_TEXT) })));
  let done = 0;
  const waiting = [...job.pages];
  const others = new AbortController();
  try {
    await Promise.all(Array.from({ length: TOGETHER }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const { uploadUrl, method, requiredHeaders } = next.upload;
        const stored = await fetch(resolveUrl(uploadUrl), { method, headers: requiredHeaders, body: pages[next.number - 1]?.file, signal: others.signal }).catch(() => { throw new ApiError('NETWORK'); });
        if (!stored.ok) throw new ApiError('STORAGE_REJECTED', stored.status);
        done += 1;
        onStep({ step: 'sending', done, total: pages.length });
      }
    }));
    await drawings.finish(job.jobId);
  } catch (error) {
    others.abort();
    // The first problem is the one to tell, also when this fails.
    await drawings.remove(job.jobId).catch(() => undefined);
    throw error;
  }
}
