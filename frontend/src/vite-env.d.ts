/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string;
  readonly VITE_CONTEXT_PATH: string;
  readonly VITE_BASE_URL: string;
  readonly VITE_PUBLIC_PATH: string;
}

/** 앱 버전(vite.config.ts 의 define) */
declare const __APP_VERSION__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
