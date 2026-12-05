/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Version aus package.json, per define in vite.config.ts gesetzt. */
  readonly VITE_APP_VERSION: string;
  /** Kurzer Commit, nur in der eigenen Fassung gesetzt (vite/appVersion.ts). */
  readonly VITE_APP_COMMIT: string;
  /** "public" oder "personal", per define in vite.config.ts; in Tests offen. */
  readonly VITE_EDITION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
