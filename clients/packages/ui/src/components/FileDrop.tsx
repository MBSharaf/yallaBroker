import { CloudUpload, FileText } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '../lib/cn';

export interface FileDropProps {
  label: string;
  hint: string;
  /** Comma-separated MIME types, as in `<input accept>`. */
  accept: string;
  fileName?: string;
  error?: string;
  labels: { prompt: string; replace: string };
  onSelect: (file: File) => void;
}

/** Single-file upload by click, keyboard or drag and drop. The parent validates the file. */
export function FileDrop({
  label,
  hint,
  accept,
  fileName,
  error,
  labels,
  onSelect,
}: FileDropProps) {
  const id = useId();
  const [dragging, setDragging] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) onSelect(file);
        }}
        className={cn(
          'flex h-full min-h-28 cursor-pointer flex-col justify-between gap-3 rounded-panel border p-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-accent',
          fileName ? 'border-solid bg-surface' : 'border-dashed bg-surface-muted/50 hover:bg-mint-tint/35',
          dragging && 'bg-mint-tint/60',
          error ? 'border-danger' : 'border-hairline',
        )}
      >
        <span className="text-sm font-semibold">{label}</span>
        <input
          type="file"
          accept={accept}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
          aria-invalid={Boolean(error)}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelect(file);
            // Lets the same file be picked again after an error.
            event.target.value = '';
          }}
        />
        {fileName ? (
          <span className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 rounded-full bg-mint-tint px-3 py-1.5 text-sm font-medium text-mint-ink">
              <FileText aria-hidden className="size-4 shrink-0" />
              <bdi className="truncate">{fileName}</bdi>
            </span>
            <span className="shrink-0 text-sm font-semibold text-ink">
              {labels.replace}
            </span>
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2 text-sm">
            <CloudUpload aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            {labels.prompt}
          </span>
        )}
        <span id={`${id}-hint`} className="text-xs text-ink-soft">
          {hint}
        </span>
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
