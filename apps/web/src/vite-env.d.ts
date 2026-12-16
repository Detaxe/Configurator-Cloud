/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_CONFIGURATOR_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
