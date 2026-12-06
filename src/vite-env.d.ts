/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 高德地图 Web 端（JS API）Key；留空则不加载地图 SDK */
  readonly VITE_AMAP_KEY?: string
  /** 后端服务根地址（不带 /api）；留空时用同源相对路径，开发走 Vite 代理 / 生产走 nginx 反代 */
  readonly VITE_API_BASE_URL?: string
  /** 调试用 JWT；正常登录会自动保存后端签发的 token，无需配置 */
  readonly VITE_API_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
