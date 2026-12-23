import { useAction } from './useAction';

const EXTENSIONS: Record<string, string> = {
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

/** A button action that fetches a file with the user's session and saves it. The server's type decides the ending of the name. */
export function useDownload(load: () => Promise<Blob>, name: string) {
  return useAction(async () => {
    const file = await load();
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.${EXTENSIONS[file.type.split(';')[0]?.trim() ?? ''] ?? 'xlsx'}`;
    link.click();
    URL.revokeObjectURL(url);
  });
}
