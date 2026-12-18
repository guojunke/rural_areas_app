/**
 * 图片下载：优先交给 App WebView 原生能力，浏览器环境走 H5 下载。
 *
 * 与客户端约定的桥接方式（按探测顺序）：
 * 1. window.BiyangBridge.downloadImage(JSON.stringify({ url, fileName })) —— Android 统一桥
 * 2. window.webkit.messageHandlers.downloadImage.postMessage({ url, fileName }) —— iOS WKWebView
 * 3. window.Android.downloadImage(url, fileName) —— Android @JavascriptInterface
 * 若均未注入，则降级为 fetch -> Blob -> a[download]；跨域失败时新开图片页供长按保存。
 */

import { apiToken } from './apiClient'

export type ImageDownloadPayload = {
  url: string
  fileName: string
  token?: string
}
declare global {
  interface Window {
    BiyangBridge?: { downloadImage?: (payload: string) => void; refresh?: () => void }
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
  let absoluteUrl = url
  try {
    absoluteUrl = new URL(url, window.location.href).href
  } catch {
    // 非法地址交给原生桥或浏览器下载逻辑处理，由其明确报错
  }
  const resolvedName = fileName || imageFileName(absoluteUrl)
  const token = apiToken()
  const payload: ImageDownloadPayload = { url: absoluteUrl, fileName: resolvedName, token }

  if (typeof window.BiyangBridge?.downloadImage === 'function') {
    window.BiyangBridge.downloadImage(JSON.stringify(payload))
    return true
  }

  if (typeof window.webkit?.messageHandlers?.downloadImage?.postMessage === 'function') {
    window.webkit.messageHandlers.downloadImage.postMessage(payload)
    return true
  }

  if (typeof window.Android?.downloadImage === 'function') {
    window.Android.downloadImage(absoluteUrl, resolvedName)
    return true
  }

  try {
    const headers = new Headers({ Accept: 'image/*' })
    if (token) headers.set('token', token)
    const response = await fetch(absoluteUrl, { mode: 'cors', credentials: 'omit', headers })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    if (!blob.type.startsWith('image/')) throw new Error('响应不是图片')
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
    const opened = window.open(absoluteUrl, '_blank', 'noopener,noreferrer')
    return Boolean(opened)
  }
}
