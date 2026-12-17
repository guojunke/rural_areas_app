/**
 * 安卓 WebView 注入的原生桥。App 外壳在 HomeScreen.kt 里通过
 * addJavascriptInterface(obj, "BiyangBridge") 暴露 refresh()。
 * window.BiyangBridge 的类型声明见 downloadImage.ts / knowledgeApi.ts。
 * 纯浏览器打开时该对象不存在，刷新退化为 JS 的 location.reload()。
 *
 * 页面不再展示可见的刷新按钮（会盖住登录页 banner），刷新能力改为
 * window.BiyangApp.refresh() 供安卓壳在需要时主动调用。
 */
declare global {
  interface Window {
    BiyangApp?: { refresh: () => void }
  }
}

/** 当前是否运行在注入了原生桥的安卓 WebView 里。 */
export function hasNativeBridge(): boolean {
  return typeof window.BiyangBridge?.refresh === 'function'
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
