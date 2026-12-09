/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CMS_URL?: string
  readonly VITE_CHECKOUT_URL?: string
  readonly VITE_CONTENT_SOURCE?: 'fixture' | 'snapshot' | 'cms'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
