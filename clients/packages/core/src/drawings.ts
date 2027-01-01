import { api } from './client';
import type { UnitDrawing } from './floorPlan';

export const DrawingPageStatus = { Waiting: 2, Sent: 3, Read: 4, Failed: 5 } as const;
export const MAX_DRAWING_PAGES = 60;

export interface DrawingPage {
  id: string;
  number: number;
  status: number;
  url: string;
  kinds: string[];
  error: string | null;
}

export interface DrawingJob {
  jobId: string;
  fileName: string;
  createdAtUtc: string;
  pages: DrawingPage[];
}

/** The units that share one drawing. */
export interface ModelDrawing {
  code: string | null;
  bedrooms: number | null;
  areaSqm: number;
  units: number;
  drawing: UnitDrawing | null;
}

export interface ProjectDrawings {
  /** Whether the service that reads the pages is connected. */
  canRead: boolean;
  units: number;
  unitsWithPlan: number;
  jobs: DrawingJob[];
  models: ModelDrawing[];
}

export interface NewDrawingPage {
  number: number;
  width: number;
  height: number;
  sizeBytes: number;
  text: string;
}

interface StartedDrawings {
  jobId: string;
  pages: { pageId: string; number: number; upload: { uploadUrl: string; method: string; requiredHeaders: Record<string, string> } }[];
}

const DEV = '/developer';

export const drawings = {
  get: (projectId: string) => api.get<ProjectDrawings>(`${DEV}/projects/${projectId}/drawings`),
  start: (projectId: string, fileName: string, pages: NewDrawingPage[]) => api.post<StartedDrawings>(`${DEV}/projects/${projectId}/drawings`, { fileName, pages }),
  finish: (jobId: string) => api.post(`${DEV}/drawings/${jobId}/finish`),
  retry: (jobId: string) => api.post(`${DEV}/drawings/${jobId}/retry`),
  remove: (jobId: string) => api.delete(`${DEV}/drawings/${jobId}`),
};

/** Whether some pages are still on their way, so the screen asks again by itself. */
export const isReading = ({ canRead, units, jobs }: ProjectDrawings) =>
  canRead && units > 0 && jobs.some(({ pages }) => pages.some(({ status }) => status === DrawingPageStatus.Waiting || status === DrawingPageStatus.Sent));
