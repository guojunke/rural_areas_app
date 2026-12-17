/**
 * 图片下载：优先交给 App WebView 原生能力，浏览器环境走 H5 下载。
 *
 * 与客户端约定的桥接方式（按探测顺序）：
 * 1. window.BiyangBridge.downloadImage({ url, fileName })  —— 双端统一桥（推荐）
 * 2. window.webkit.messageHandlers.downloadImage.postMessage({ url, fileName }) —— iOS WKWebView
 * 3. window.Android.downloadImage(url, fileName) —— Android @JavascriptInterface
 * 若均未注入，则降级为 fetch -> Blob -> a[download]；跨域失败时新开图片页供长按保存。
 */

export type ImageDownloadPayload = {
  url: string
  fileName: string
}

declare global {
  interface Window {
    BiyangBridge?: { downloadImage?: (payload: ImageDownloadPayload) => void; refresh?: () => void }
    Android?: { downloadImage?: (url: string, fileName: string) => void }
    webkit?: {
      messageHandlers?: {
        downloadImage?: { postMessage?: (payload: ImageDownloadPayload) => void }
      }
    }
  }
}

/** 从地址中提取文件名，缺失扩展名时生成一个兜底名称 */
export function imageFileName(url: string): string {
  try {
    const parsed = new URL(url, window.location.href)
    const name = decodeURIComponent(parsed.pathname.split('/').pop() ?? '')
    if (name && /\.[a-z0-9]{2,6}$/i.test(name)) return name
  } catch {
    // 非法地址时走兜底名称
  }
  return `image-${Date.now()}.jpg`
}

/** 触发下载，返回是否找到可用的下载通道；fileName 可指定真实附件名 */
export async function downloadImage(url: string, fileName?: string): Promise<boolean> {
  const resolvedName = fileName || imageFileName(url)
  const payload: ImageDownloadPayload = { url, fileName: resolvedName }

  if (typeof window.BiyangBridge?.downloadImage === 'function') {
    window.BiyangBridge.downloadImage(payload)
    return true
  }

  if (typeof window.webkit?.messageHandlers?.downloadImage?.postMessage === 'function') {
    window.webkit.messageHandlers.downloadImage.postMessage(payload)
    return true
  }

  if (typeof window.Android?.downloadImage === 'function') {
    window.Android.downloadImage(url, resolvedName)
    return true
  }

  try {
    const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = resolvedName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    return true
  } catch {
    const opened = window.open(url, '_blank', 'noopener,noreferrer')
    return Boolean(opened)
  }
}
