/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 高德地图 Web 端（JS API）Key；留空则不加载地图 SDK */
  readonly VITE_AMAP_KEY?: string
  /** 后端服务根地址，例如 http://192.168.1.10:8080；留空时图片上传走本机持久化 */
  readonly VITE_API_BASE_URL?: string
  /** 后端 JWT；留空时尝试读取 localStorage 的 biyang.api.token */
  readonly VITE_API_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
