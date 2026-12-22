/**
 * 安卓 WebView 注入的原生桥。App 外壳在 HomeScreen.kt 里通过
 * addJavascriptInterface(obj, "BiyangBridge") 暴露 refresh / downloadImage / openFile / amapNavigate。
 * 纯浏览器打开时该对象不存在，各能力自行降级为 H5 实现。
 *
 * window.BiyangBridge 的类型在本文件统一声明，其它 services 只使用、不再重复声明
 * （重复声明同名属性会触发接口合并类型冲突）。
 *
 * 页面不再展示可见的刷新按钮（会盖住登录页 banner），刷新能力改为
 * window.BiyangApp.refresh() 供安卓壳在需要时主动调用。
 */
declare global {
  interface Window {
    BiyangApp?: { refresh: () => void }
    /**
     * 原生定位结果回调（由安卓壳通过 evaluateJavascript 调用）。
     * payload 为 JSON 字符串：{ ok, lng, lat, accuracy, provider, elapsed } 或 { ok:false, code, message }。
     * 坐标为 GCJ-02，可直接用于高德地图打点。
     */
    BiyangLocation?: (requestId: string, payload: string) => void
    BiyangBridge?: {
      /** 清缓存 + 换 cache-buster 重载当前入口（保留登录态） */
      refresh?: () => void
      /** 附件/图片下载落盘，payload 为 JSON 字符串 { url, fileName, token? } */
      downloadImage?: (payload: string) => void
      /** 下载附件到缓存并用系统应用打开，payload 为 JSON 字符串 { url, fileName, mime?, token? }；无应用可打开时原生回落下载 */
      openFile?: (payload: string) => void
      /** 高德导航，payload 为 JSON 字符串 { lng, lat, name, mode }（GCJ-02），未装高德时原生降级网页版 */
      amapNavigate?: (payload: string) => void
      /**
       * 原生取一次定位：立即返回，结果异步回调 window.BiyangLocation(requestId, payload)。
       * 坐标已在原生侧转成 GCJ-02，避开 WebView 里 H5 定位被降级成 IP 定位的问题。
       */
      getLocation?: (requestId: string) => void
    }
  }
}

/** 当前是否运行在注入了原生桥的安卓 WebView 里。 */
export function hasNativeBridge(): boolean {
  return typeof window.BiyangBridge?.refresh === 'function'
}

/**
 * 当前是否可走原生定位。
 * 老版本壳没有 getLocation 方法，返回 false 时调用方应回落高德 H5 定位。
 */
export function hasNativeLocation(): boolean {
  return typeof window.BiyangBridge?.getLocation === 'function'
}

/**
 * 刷新当前页：App 内走原生刷新（清缓存 + 换 cache-buster 重载，保留登录态），
 * 浏览器里直接 JS 重载。原生调用异常时兜底到 JS 重载，避免按钮点了没反应。
 */
export function refreshPage(): void {
  if (hasNativeBridge()) {
    try {
      window.BiyangBridge?.refresh?.()
      return
    } catch {
      // 原生桥调用失败，下面的 JS 重载兜底
    }
  }
  window.location.reload()
}

/** 把刷新能力暴露给安卓壳（无可见 UI），应用启动时调用一次。 */
export function exposeRefreshToNative(): void {
  window.BiyangApp = { refresh: refreshPage }
}
