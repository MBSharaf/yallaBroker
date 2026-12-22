/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SAMPLE_DATA?: string;
  readonly VITE_BASE_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
