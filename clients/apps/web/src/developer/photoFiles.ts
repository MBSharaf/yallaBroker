import { catalog, CatalogAssetOwnerKind, CatalogAssetRole, toUploadFile } from '@yallabroker/core';

const MAX_SIDE = 1600;
const MAX_PAGES = 20;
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

/** Every page of a PDF as a photo. The reader is loaded only when somebody chooses a PDF. */
export async function photosOfPdf(file: File): Promise<File[]> {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const photos: File[] = [];
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number += 1) {
      const page = await pdf.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(size.width, size.height) });
      const { canvas, context } = canvasOf(viewport.width, viewport.height);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      photos.push(await toJpeg(canvas, `${file.name.replace(/\.pdf$/i, '')}-${number}.jpg`));
    }
    return photos;
  } finally {
    await task.destroy();
  }
}

/** Adds photos and PDFs to a project. A PDF also stays as a brochure that people can download. */
export async function addProjectPhotos(projectId: string, files: File[], onProgress: (done: number, total: number) => void) {
  const photos: File[] = [];
  for (const file of files) {
    if (file.type === 'application/pdf') {
      photos.push(...(await photosOfPdf(file)));
      await catalog.uploadAsset(CatalogAssetOwnerKind.Project, projectId, CatalogAssetRole.BrochurePdf, toUploadFile(file));
    } else {
      photos.push(await lightPhoto(file));
    }
  }
  for (const [index, photo] of photos.entries()) {
    onProgress(index + 1, photos.length);
    await catalog.uploadAsset(CatalogAssetOwnerKind.Project, projectId, CatalogAssetRole.GalleryImage, toUploadFile(photo));
  }
  return photos.length;
}
