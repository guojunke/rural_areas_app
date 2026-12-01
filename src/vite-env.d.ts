/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 高德地图 Web 端（JS API）Key；留空则不加载地图 SDK */
  readonly VITE_AMAP_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
