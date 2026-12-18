/**
 * 知识库（政策 / 规范文件）数据层。
 *
 * 后端契约（rural_areas main 88e77fa，线上 8082 实测一致）：
 * - GET  /api/policyDocument/listPolicyDocumentData?type=&keyword=&pageNum=&pageSize=
 *        分页 { dataList, total }，行 { id, gmtCreate, fileName, type, fileNameList }
 *        type 固定取值：政策 / 标段规范；fileNameList 是附件名数组，可含 pdf/docx 等
 * - POST /api/policyDocument/add       multipart：files（重复字段）+ fileName + type
 * - POST /api/policyDocument/delete    JSON：{ id }
 * - GET  /file/download?fileName=      附件内容（免鉴权，Content-Disposition: inline）
 *
 * 数据只认服务器；演示登录 / 接口失败回落 mock 并标注，不在本机持久化文件内容。
 * 与目录数据一样按账号隔离：切换账号立即失效，避免串用上一账号的数据。
 */
import { useSyncExternalStore } from 'react'
import { policyDocuments, standardDocuments, type MockDocument } from '../constant/mockDocuments'
import { apiFileUrl, apiGet, apiPost, apiToken, apiUpload, ApiError } from './apiClient'

export type KnowledgeKind = 'policy' | 'standard'

export const KIND_TYPE: Record<KnowledgeKind, string> = {
  policy: '政策',
  standard: '标段规范',
}

export type KnowledgeAttachment = {
  fileName: string
  /** 附件下载地址（绝对 URL，可直接预览 / fetch） */
  url: string
  isPdf: boolean
  /** 是否图片：图片与 PDF 支持在线查看，其余格式只提供下载 */
  isImage: boolean
}

export type KnowledgeDocument = {
  id: string
  kind: KnowledgeKind
  /** 后端 fileName：业务标题 */
  title: string
  /** 后端 fileNameList[0]：真实附件文件名，列表优先展示；无附件时回落到 title */
  realName?: string
  /** 展示用扩展名（大写），从首个附件推断；mock 固定 PDF */
  fileType: string
  /** yyyy-MM-dd */
  publishDate: string
  category?: string
  level?: 1 | 2 | 3
  attachments: KnowledgeAttachment[]
  source: 'live' | 'demo'
}

export type KnowledgeMeta = {
  mode: 'live' | 'demo'
  account: string
  loadedAt: string
  errors: string[]
}

/** 上传成功后请求重新拉取服务器知识库列表（不本机回显） */
export const KNOWLEDGE_REFRESH_EVENT = 'biyang:knowledge-refresh'

export function requestKnowledgeRefresh(): void {
  window.dispatchEvent(new Event(KNOWLEDGE_REFRESH_EVENT))
}

type ApiRow = {
  id?: number | string | null
  gmtCreate?: string | null
  fileName?: string | null
  type?: string | null
  fileNameList?: string[] | null
}

type ApiPage = { dataList?: ApiRow[] | null; total?: number | null }

function extOf(fileName: string): string {
  const match = /\.([a-z0-9]{1,6})$/i.exec(fileName)
  return match ? match[1].toUpperCase() : 'FILE'
}

/** 可在线查看的图片格式 */
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i
/** 常见可上传格式：文档 / 表格 / 演示 / 图片 / 文本 / 压缩包 */
const UPLOAD_EXT = /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv|rtf|md|png|jpe?g|gif|webp|bmp|svg|zip|rar|7z)$/i
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024

export const UPLOAD_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.rtf,.md,.png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.zip,.rar,.7z'
export const UPLOAD_HINT = '支持 PDF、Word、Excel、PPT、图片、文本、压缩包等常见格式，单个不超过 200 MB'

function mockToDocument(doc: MockDocument, kind: KnowledgeKind): KnowledgeDocument {
  return {
    id: doc.id,
    kind,
    title: doc.title,
    fileType: 'PDF',
    publishDate: doc.publishDate,
    category: doc.category,
    level: doc.level,
    attachments: [],
    source: 'demo',
  }
}

const MOCK_DOCS: Record<KnowledgeKind, KnowledgeDocument[]> = {
  policy: policyDocuments.map((doc) => mockToDocument(doc, 'policy')),
  standard: standardDocuments.map((doc) => mockToDocument(doc, 'standard')),
}

function mapRow(row: ApiRow, kind: KnowledgeKind): KnowledgeDocument {
  const attachments: KnowledgeAttachment[] = (row.fileNameList ?? [])
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
    .map((fileName) => ({
      fileName,
      url: apiFileUrl(fileName),
      isPdf: /\.pdf$/i.test(fileName),
      isImage: IMAGE_EXT.test(fileName),
    }))
  const first = attachments[0]
  return {
    id: String(row.id ?? ''),
    kind,
    title: row.fileName ?? '未命名文件',
    realName: first?.fileName,
    fileType: first ? extOf(first.fileName) : 'PDF',
    publishDate: (row.gmtCreate ?? '').slice(0, 10),
    category: row.type ?? KIND_TYPE[kind],
    attachments,
    source: 'live',
  }
}

let docs: Record<KnowledgeKind, KnowledgeDocument[]> = {
  policy: MOCK_DOCS.policy,
  standard: MOCK_DOCS.standard,
}
let meta: KnowledgeMeta = { mode: 'demo', account: '', loadedAt: '', errors: [] }
let version = 0
const listeners = new Set<() => void>()

function notify(): void {
  version += 1
  for (const listener of listeners) listener()
}

export function subscribeKnowledge(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function getKnowledgeVersion(): number {
  return version
}

export function getKnowledgeMeta(): KnowledgeMeta {
  return meta
}

/**
 * 读取某分类的文件快照。
 * 注意：React Compiler 会把「模块函数 + 相同入参」缓存起来，因此调用方必须把
 * useKnowledgeVersion() 的版本号作为第二参数传入，刷新后才能拿到新数组。
 */
export function getKnowledgeDocs(kind: KnowledgeKind, version?: number): KnowledgeDocument[] {
  void version
  return docs[kind]
}

/**
 * 政策 / 规范统一列表：按发布日期倒序合并，两个分类共用同一套查询与展示逻辑。
 * 调用方同样要把 useKnowledgeVersion() 的版本号传入，避免 React Compiler 缓存旧快照。
 */
export function getAllKnowledgeDocs(version?: number): KnowledgeDocument[] {
  void version
  return [...docs.policy, ...docs.standard].sort((a, b) => b.publishDate.localeCompare(a.publishDate))
}

/** 全局查找：详情路由按 id 定位，不依赖分类；演示 id 与后端数字 id 都能命中 */
export function findKnowledgeDocument(id: string | undefined, version?: number): KnowledgeDocument | undefined {
  void version
  if (!id) return undefined
  return [...docs.policy, ...docs.standard].find((doc) => doc.id === id)
}

export function useKnowledgeVersion(): number {
  return useSyncExternalStore(subscribeKnowledge, getKnowledgeVersion, getKnowledgeVersion)
}

export function useKnowledgeMeta(): KnowledgeMeta {
  return useSyncExternalStore(subscribeKnowledge, getKnowledgeMeta, getKnowledgeMeta)
}

/** 账号切换 / 演示登录：立刻回到 mock，不等任何请求 */
export function resetKnowledge(account: string): void {
  docs = { policy: MOCK_DOCS.policy, standard: MOCK_DOCS.standard }
  meta = { mode: 'demo', account, loadedAt: '', errors: [] }
  notify()
}

let inFlight: { account: string; promise: Promise<void> } | null = null

/**
 * 加载服务器知识库；两个分类分别容错，单类失败只回落该类 mock 并记录摘要。
 * 非真实登录直接回落，不请求接口，避免 401 把演示用户踢回登录页。
 */
export function loadKnowledge(account: string, canUseApi: boolean, force = false): Promise<void> {
  if (getKnowledgeMeta().account !== account) resetKnowledge(account)
  if (!canUseApi) return Promise.resolve()
  if (!force && meta.loadedAt && meta.mode === 'live') return Promise.resolve()
  if (inFlight?.account === account) return inFlight.promise

  const promise = (async () => {
    const results = await Promise.allSettled([
      apiGet<ApiPage>('/api/policyDocument/listPolicyDocumentData', {
        type: KIND_TYPE.policy, pageNum: 1, pageSize: 100,
      }),
      apiGet<ApiPage>('/api/policyDocument/listPolicyDocumentData', {
        type: KIND_TYPE.standard, pageNum: 1, pageSize: 100,
      }),
    ])
    const errors: string[] = []
    const next = { ...docs }
    ;(['policy', 'standard'] as const).forEach((kind, index) => {
      const result = results[index]
      if (result.status === 'fulfilled') {
        next[kind] = (result.value.dataList ?? []).map((row) => mapRow(row, kind))
      } else {
        next[kind] = MOCK_DOCS[kind]
        errors.push(kind === 'policy' ? '政策文件' : '规范文件')
      }
    })
    docs = next
    meta = {
      mode: errors.length === 2 ? 'demo' : 'live',
      account,
      loadedAt: new Date().toISOString(),
      errors,
    }
    notify()
  })().catch((error: unknown) => {
    // apiGet 理论上不会抛出到此处（allSettled 已吞掉），仅兜底防止 inFlight 卡死
    resetKnowledge(account)
    meta = { ...meta, errors: [error instanceof ApiError ? error.message : '知识库'] }
    notify()
  }).finally(() => {
    inFlight = null
  })

  inFlight = { account, promise }
  return promise
}

/** 校验选择的文件：常见文档 / 图片 / 压缩包均可，在线查看仍只支持 PDF 与图片 */
export function validateUploadFiles(files: File[]): string {
  if (files.length === 0) return '请选择要上传的文件'
  const unsupported = files.find((file) => !UPLOAD_EXT.test(file.name))
  if (unsupported) return `不支持的格式：${unsupported.name}。${UPLOAD_HINT}`
  if (files.some((file) => file.size === 0)) return '不能上传空文件'
  if (files.some((file) => file.size > MAX_UPLOAD_BYTES)) return '单个文件不能超过 200 MB'
  return ''
}

/** 上传政策 / 规范文件：fileName 是标题，files 可多个；成功后由服务器重建列表 */
export async function uploadKnowledgeDocument(
  kind: KnowledgeKind,
  title: string,
  files: File[],
): Promise<void> {
  const trimmed = title.trim()
  if (!trimmed) throw new ApiError('请填写文件名称')
  const invalid = validateUploadFiles(files)
  if (invalid) throw new ApiError(invalid)
  const form = new FormData()
  form.append('fileName', trimmed)
  form.append('type', KIND_TYPE[kind])
  for (const file of files) form.append('files', file, file.name)
  await apiUpload<void>('/api/policyDocument/add', form)
}

/** 删除文件记录及其全部附件（权限由后端按角色判定） */
export async function deleteKnowledgeDocument(doc: KnowledgeDocument): Promise<void> {
  if (doc.source !== 'live' || !/^\d+$/.test(doc.id)) {
    throw new ApiError('演示数据不支持删除')
  }
  await apiPost<void>('/api/policyDocument/delete', { id: Number(doc.id) })
}

declare global {
  interface Window {
    BiyangBridge?: { downloadImage?: (payload: string) => void; refresh?: () => void }
  }
}

/** 下载结果：saved=已落盘，opened=回退到新窗口打开，failed=失败 */
export type DownloadOutcome = 'saved' | 'opened' | 'failed'

/** 下载附件：后端 /file/download 是 inline，前端用 Blob + a[download] 强制落盘 */
export async function downloadKnowledgeAttachment(attachment: KnowledgeAttachment): Promise<DownloadOutcome> {
  const fileName = attachment.fileName || 'document.pdf'
  const token = apiToken()
  if (typeof window.BiyangBridge?.downloadImage === 'function') {
    window.BiyangBridge.downloadImage(JSON.stringify({ url: attachment.url, fileName, token }))
    return 'saved'
  }
  try {
    const headers = new Headers({ Accept: '*/*' })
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
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
    return 'saved'
  } catch {
    const opened = window.open(attachment.url, '_blank', 'noopener,noreferrer')
    return opened ? 'opened' : 'failed'
  }
}
