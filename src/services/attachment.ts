/**
 * 附件统一打开 / 下载服务（阶段一）。
 *
 * 分流口径：
 * - PDF：沿用前端 pdfjs 在线查看；
 * - 图片：沿用前端 MediaLightbox 在线查看；
 * - 其余格式（Word / Excel / PPT / 文本 / 压缩包等）：
 *   安卓壳内由原生下载到缓存目录，再用系统已安装的应用打开（FileProvider 授权）；
 *   浏览器环境回落 Blob 落盘 / 新窗口打开。
 *
 * 类型判定以文件名扩展名为准，MIME 仅作兜底；与原生桥的口径保持一致。
 */
import { apiToken } from './apiClient'
import { hasNativeBridge } from './nativeBridge'

/** 附件引用：知识库附件与工程详情资料行归一化后的入参 */
export type AttachmentRef = {
  url: string
  fileName: string
  /** 已知 MIME（可选），缺失时按扩展名推断 */
  mime?: string
  /** 附件是否 PDF（由上层数据预先判定，避免重复正则） */
  isPdf?: boolean
  /** 附件是否图片 */
  isImage?: boolean
  token?: string
}

export type AttachmentKind = 'pdf' | 'image' | 'other'

/** 打开 / 下载结果：opened=已由应用打开，saved=已落盘，opened-web=新窗口打开，failed=失败 */
export type AttachmentOutcome = 'opened' | 'saved' | 'opened-web' | 'failed'

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i
const PDF_EXT = /\.pdf$/i

/** 扩展名 → 常见 MIME（用于系统应用选择；未命中时兜底 application/octet-stream） */
const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  rtf: 'application/rtf',
  md: 'text/markdown',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
}

export function extOf(fileName: string): string {
  const match = /\.([a-z0-9]{1,6})$/i.exec(fileName)
  return match ? match[1].toLowerCase() : ''
}

/** 判定附件可在线查看的类别：pdf / image / other */
export function attachmentKindOf(attachment: AttachmentRef): AttachmentKind {
  if (attachment.isPdf ?? PDF_EXT.test(attachment.fileName)) return 'pdf'
  if (attachment.isImage ?? IMAGE_EXT.test(attachment.fileName)) return 'image'
  return 'other'
}

/** 按扩展名推断 MIME，未知类型给二进制兜底 */
export function mimeOf(attachment: AttachmentRef): string {
  const ext = extOf(attachment.fileName)
  return attachment.mime || EXT_MIME[ext] || 'application/octet-stream'
}

/** 调用原生 openFile：下载到缓存并用系统应用打开（桥存在才调用） */
function nativeOpenFile(attachment: AttachmentRef): boolean {
  const bridge = window.BiyangBridge
  if (typeof bridge?.openFile !== 'function') return false
  const payload = {
    url: attachment.url,
    fileName: attachment.fileName,
    mime: mimeOf(attachment),
    token: attachment.token ?? apiToken(),
  }
  bridge.openFile(JSON.stringify(payload))
  return true
}

/** 调用原生 downloadImage：纯下载到下载目录 / 相册，不调起应用（桥存在才调用） */
function nativeDownloadFile(attachment: AttachmentRef): boolean {
  const bridge = window.BiyangBridge
  if (typeof bridge?.downloadImage !== 'function') return false
  const payload = {
    url: attachment.url,
    fileName: attachment.fileName,
    token: attachment.token ?? apiToken(),
  }
  bridge.downloadImage(JSON.stringify(payload))
  return true
}

/** 浏览器兜底：fetch Blob 强制落盘，失败再新开窗口由浏览器处理 */
async function downloadInBrowser(attachment: AttachmentRef): Promise<AttachmentOutcome> {
  try {
    const headers = new Headers({ Accept: '*/*' })
    const token = attachment.token ?? apiToken()
    if (token) headers.set('token', token)
    const response = await fetch(attachment.url, { headers })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    if (/^(application\/json|text\/html)/i.test(blob.type)) {
      throw new Error('服务器未返回附件文件')
    }
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = attachment.fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    return 'saved'
  } catch {
    // 落盘失败：新开窗口让浏览器自己处理（在线预览 / 下载）
    const opened = window.open(attachment.url, '_blank', 'noopener,noreferrer')
    return opened ? 'opened-web' : 'failed'
  }
}

/**
 * 仅壳内用系统应用打开附件；浏览器环境不可用，返回 false。
 * 供占位卡片按环境决定是否展示「用其他应用打开」按钮。
 */
export function openWithNative(attachment: AttachmentRef): boolean {
  return nativeOpenFile(attachment)
}

/** 当前是否运行在注入原生桥的安卓壳内（浏览器打开为 false） */
export function isNativeApp(): boolean {
  return hasNativeBridge()
}

/**
 * 下载附件：壳内交给原生存到下载目录 / 相册；浏览器 Blob 落盘 / 新窗口。
 * 下载结果以原生 Toast 为准，前端只做中性提示。
 */
export async function downloadAttachment(attachment: AttachmentRef): Promise<AttachmentOutcome> {
  if (nativeDownloadFile(attachment)) return 'saved'
  return downloadInBrowser(attachment)
}

/**
 * 打开 / 下载一个非在线查看类附件。
 * PDF、图片应直接走对应查看器，不要调用本函数。
 * 壳内由原生下载 + 系统应用打开；浏览器回落 Blob 落盘 / 新窗口。
 */
export async function openAttachment(attachment: AttachmentRef): Promise<AttachmentOutcome> {
  if (nativeOpenFile(attachment)) return 'opened'
  return downloadInBrowser(attachment)
}
