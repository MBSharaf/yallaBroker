import type { DocumentRequirement, UploadFile } from './onboarding';

export interface SelectedDocument<FileType = File> {
  file?: FileType;
  error?: 'type' | 'size' | 'missing';
}

export type SelectedDocuments = Record<string, SelectedDocument | undefined>;

export function checkFile<FileType extends { type: string; size: number }>(
  file: FileType,
  { allowedMimeTypes, maxFileSizeBytes }: DocumentRequirement,
): SelectedDocument<FileType> {
  const allowed = allowedMimeTypes.split(',').map((type) => type.trim().toLowerCase());
  if (!allowed.includes(file.type.toLowerCase())) return { error: 'type' };
  if (file.size === 0 || file.size > maxFileSizeBytes) return { error: 'size' };
  return { file };
}

/** Marks every required document that has no valid file. */
export function flagMissing(requirements: DocumentRequirement[], selected: SelectedDocuments) {
  const missing = requirements.filter(
    ({ documentCode, isRequired }) => isRequired && !selected[documentCode]?.file,
  );
  return Object.fromEntries(
    missing.map(({ documentCode }) => [
      documentCode,
      { error: selected[documentCode]?.error ?? 'missing' } satisfies SelectedDocument,
    ]),
  );
}

/** Wraps a browser File. */
export const toUploadFile = (file: File): UploadFile => ({
  name: file.name,
  type: file.type,
  size: file.size,
  body: file,
});

export const megabytes = (bytes: number) => Math.floor(bytes / 1_048_576);

/** "application/pdf, image/jpeg" becomes "PDF, JPG". */
export const formatNames = (mimeTypes: string) =>
  mimeTypes
    .split(',')
    .map((type) => type.trim().split('/').at(-1)?.toUpperCase().replace('JPEG', 'JPG'))
    .join(', ');
