/**
 * 施工日志 / 监理日志数据层。
 *
 * 真实登录走后端 /api/worklog；演示登录沿用 localStorage，保证无后端时页面可预览。
 */
import { apiFileUrl, apiGet, apiPost, apiUpload } from './apiClient'
import { readAuthUser } from './auth'
import { compressImage, MAX_IMAGE_SIZE } from './imageFiles'

export type LogKind = 'construction' | 'supervision'
export type LogStatus = 'pending' | 'approved' | 'rejected'
export type WorkLogId = number | string

export type WorkLogImage = {
  id?: string
  name: string
  url: string
  fileName?: string
}

export type WorkLogItem = {
  id: WorkLogId
  kind: LogKind
  tenderId?: number
  serialNo: number
  status: LogStatus
  content: string
  reporterName: string
  submitTime: string
  reviewedAt: string
  reviewComment: string
  entryCount: number
  imageList: WorkLogImage[]
}

export type WorkLogEntry = {
  id: WorkLogId
  round: number
  content: string
  status: LogStatus
  submitTime: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: WorkLogImage[]
}

export type WorkLogDetail = {
  id: WorkLogId
  kind: LogKind
  serialNo: number
  status: LogStatus
  reporterName: string
  submitTime: string
  entries: WorkLogEntry[]
}

export type WorkLogPermissions = {
  canSubmit: LogKind[]
  canReview: LogKind[]
}

export type WorkLogPage = {
  dataList: WorkLogItem[]
  total: number
}

export type WorkLogDraft = {
  content: string
  images: WorkLogImage[]
}

export const LOG_KIND_LABELS: Record<LogKind, string> = {
  construction: '施工日志',
  supervision: '监理日志',
}

export const LOG_STATUS_LABELS: Record<LogStatus, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
}

export const MAX_IMAGE_COUNT = 9

const STORAGE_KEY = 'biyang.work.logs.v1'

type LocalEntry = {
  id: string
  round: number
  content: string
  status: LogStatus
  submitTime: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: WorkLogImage[]
}

type LocalLog = {
  id: string
  kind: LogKind
  tenderId?: number
  serialNo: number
  status: LogStatus
  reporterName: string
  submitTime: string
  entries: LocalEntry[]
}

type LegacyLog = {
  id: string
  kind: LogKind
  title?: string
  content: string
  images: WorkLogImage[]
  author: string
  createdAt: string
  updatedAt: string
  status: LogStatus
  reviewComment: string
  reviewedAt: string
}

function demoRoleId(): number {
  const user = readAuthUser()
  if (!user) return 1
  if (typeof user.roleId === 'number') return user.roleId
  const label = `${user.displayName ?? ''}${user.account ?? ''}`
  if (label.includes('监理')) return 4
  if (label.includes('施工')) return 3
  if (label.includes('业主')) return 2
  return 1
}

/** 判断上报权限。 */
export function canSubmit(permissions: WorkLogPermissions, kind: LogKind): boolean {
  return permissions.canSubmit.includes(kind)
}

/** 判断审核权限。 */
export function canReview(permissions: WorkLogPermissions, kind: LogKind): boolean {
  return permissions.canReview.includes(kind)
}

/** 处理选中的图片：压缩后转成本地预览数据。 */
export async function prepareImages(files: File[]): Promise<WorkLogImage[]> {
  const urls = await Promise.all(files.map(compressImage))
  return urls.map((url, index) => ({
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: files[index].name || `日志图片_${index + 1}.jpg`,
    url,
  }))
}

/** 校验选中的图片文件。 */
export function validateImages(files: File[], currentCount: number): string {
  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length === 0) return '请选择图片文件'
  if (images.some((file) => file.size > MAX_IMAGE_SIZE)) return '单张图片不能超过 10 MB'
  if (currentCount >= MAX_IMAGE_COUNT) return `最多上传 ${MAX_IMAGE_COUNT} 张图片`
  return ''
}

/** 取权限。 */
export async function fetchPermissions(demo: boolean): Promise<WorkLogPermissions> {
  if (demo) {
    const roleId = demoRoleId()
    return {
      canSubmit: roleId === 3 ? ['construction'] : roleId === 4 ? ['supervision'] : [],
      canReview: roleId === 2 ? ['supervision'] : roleId === 4 ? ['construction'] : [],
    }
  }
  return apiGet<WorkLogPermissions>('/api/worklog/permissions')
}

/** 按上报时间倒序：最新上报的排在最前，列表序号由展示顺序生成。 */
function sortByLatest<T extends { serialNo: number; submitTime: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.submitTime.localeCompare(a.submitTime) || b.serialNo - a.serialNo)
}

/** 取全部日志（不分页）：逐页读完服务端数据，演示登录直接返回本地全量。 */
export async function listAllWorkLogs(
  demo: boolean,
  kind: LogKind,
  roleId?: number,
  tenderId?: number,
): Promise<WorkLogPage> {
  const role = roleId ?? (demo ? demoRoleId() : undefined)
  if (demo) {
    const rows = sortByLatest(readLocal(kind)
      .filter((row) => tenderId == null || row.tenderId === tenderId)
      .filter((row) => !(role === 2 && kind === 'construction' && row.status !== 'approved')))
      .map(toItem)
    return { dataList: rows, total: rows.length }
  }

  const pageSize = 200
  const dataList: WorkLogItem[] = []
  const seen = new Set<WorkLogId>()
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY

  while (dataList.length < total) {
    const page = await apiGet<WorkLogPage>('/api/worklog/list', { kind, tenderId, pageNum, pageSize })
    const fresh = page.dataList.filter((row) => !seen.has(row.id))
    if (fresh.length === 0) break
    fresh.forEach((row) => seen.add(row.id))
    dataList.push(...fresh)
    total = page.total
    if (page.dataList.length === 0) break
    pageNum += 1
  }

  const visible = dataList
    .filter((row) => tenderId == null || row.tenderId == null || row.tenderId === tenderId)
    .filter((row) => !(role === 2 && kind === 'construction' && row.status !== 'approved'))
  return { dataList: sortByLatest(visible), total: visible.length }
}

/** 取日志列表（分页，兼容按状态筛选的调用方）。 */
export async function listWorkLogs(
  demo: boolean,
  kind: LogKind,
  status: LogStatus | 'all',
  pageNum: number,
  pageSize: number,
): Promise<WorkLogPage> {
  if (demo) {
    const rows = sortByLatest(readLocal(kind).filter((row) => status === 'all' || row.status === status))
      .map(toItem)
    return { dataList: rows.slice((pageNum - 1) * pageSize, pageNum * pageSize), total: rows.length }
  }
  return apiGet<WorkLogPage>('/api/worklog/list', {
    kind,
    status: status === 'all' ? undefined : status,
    pageNum,
    pageSize,
  })
}

/** 取待我审核列表。 */
export async function listReviewWorkLogs(
  demo: boolean,
  kind: LogKind,
  pageNum: number,
  pageSize: number,
): Promise<WorkLogPage> {
  if (demo) {
    const rows = sortByLatest(readLocal(kind).filter((row) => row.status === 'pending'))
      .map(toItem)
    return { dataList: rows.slice((pageNum - 1) * pageSize, pageNum * pageSize), total: rows.length }
  }
  return apiGet<WorkLogPage>('/api/worklog/reviewList', { kind, pageNum, pageSize })
}

/** 当前账号的待办日志数量：审核角色取待我审核列表，上报角色取被驳回日志列表。 */
export async function fetchWorkLogPendingCount(
  demo: boolean,
  kind: LogKind,
  permissions: WorkLogPermissions,
  roleId?: number,
): Promise<number> {
  try {
    const role = roleId ?? (demo ? demoRoleId() : undefined)
    if (role === 2 && kind === 'construction') return 0
    if (role === 2 && kind === 'supervision') {
      const page = await listReviewWorkLogs(demo, kind, 1, 200)
      return page.total
    }
    if (role === 4 && kind === 'construction') {
      const page = await listReviewWorkLogs(demo, kind, 1, 200)
      return page.total
    }
    if (role === 3 && kind === 'construction') {
      const page = await listWorkLogs(demo, kind, 'rejected', 1, 200)
      return page.total
    }
    if (role === 4 && kind === 'supervision') {
      const page = await listWorkLogs(demo, kind, 'rejected', 1, 200)
      return page.total
    }
    if (role !== undefined) return 0
    if (canReview(permissions, kind)) {
      const page = await listReviewWorkLogs(demo, kind, 1, 200)
      return page.total
    }
    if (canSubmit(permissions, kind)) {
      const page = await listWorkLogs(demo, kind, 'rejected', 1, 200)
      return page.total
    }
    return 0
  } catch {
    return 0
  }
}

/** 取日志详情。 */
export async function fetchWorkLogDetail(demo: boolean, id: WorkLogId): Promise<WorkLogDetail> {
  if (demo) {
    const row = readAll().find((item) => item.id === String(id))
    if (!row) throw new Error('日志不存在')
    return {
      id: row.id,
      kind: row.kind,
      serialNo: row.serialNo,
      status: row.status,
      reporterName: row.reporterName,
      submitTime: row.submitTime,
      entries: row.entries.map(toEntry),
    }
  }
  return apiGet<WorkLogDetail>('/api/worklog/detail', { id: Number(id) })
}

/** 上报日志。 */
export async function submitWorkLog(
  demo: boolean,
  kind: LogKind,
  draft: WorkLogDraft,
  tenderId?: number,
): Promise<WorkLogId> {
  if (demo) {
    const roleId = demoRoleId()
    const allowed = (kind === 'construction' && roleId === 3)
      || (kind === 'supervision' && roleId === 4)
    if (!allowed) throw new Error('当前角色无权上报该日志')
    const serialNo = readLocal(kind).reduce((max, row) => Math.max(max, row.serialNo), 0) + 1
    const timestamp = now()
    const local: LocalLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      tenderId,
      serialNo,
      status: 'pending',
      reporterName: '现场人员',
      submitTime: timestamp,
      entries: [newLocalEntry(1, draft, timestamp)],
    }
    writeLocal([local, ...readAll()])
    return local.id
  }
  const data = await apiUpload<{ id: number }>('/api/worklog/submit', await buildForm(draft, kind, tenderId))
  return data.id
}

/** 驳回后重新上报。 */
export async function resubmitWorkLog(
  demo: boolean,
  id: WorkLogId,
  draft: WorkLogDraft,
): Promise<WorkLogId> {
  if (demo) {
    const roleId = demoRoleId()
    const rows = readAll()
    const row = rows.find((item) => item.id === String(id))
    const allowed = (row?.kind === 'construction' && roleId === 3)
      || (row?.kind === 'supervision' && roleId === 4)
    if (!allowed) throw new Error('当前角色无权重新上报该日志')
    if (!row || row.status !== 'rejected') throw new Error('日志状态不允许重新上报')
    const timestamp = now()
    const round = row.entries.reduce((max, entry) => Math.max(max, entry.round), 0) + 1
    row.entries.push(newLocalEntry(round, draft, timestamp))
    row.status = 'pending'
    row.submitTime = timestamp
    writeLocal(rows)
    return row.id
  }
  const form = await buildForm(draft)
  form.append('id', String(id))
  await apiUpload<{ id: number }>('/api/worklog/resubmit', form)
  return id
}

/** 审核日志。 */
export async function reviewWorkLog(
  demo: boolean,
  id: WorkLogId,
  decision: 'approve' | 'reject',
  comment: string,
): Promise<void> {
  if (demo) {
    const roleId = demoRoleId()
    const rows = readAll()
    const row = rows.find((item) => item.id === String(id))
    const allowed = (row?.kind === 'construction' && roleId === 4)
      || (row?.kind === 'supervision' && roleId === 2)
    if (!allowed) throw new Error('当前角色无权审核该日志')
    if (!row || row.status !== 'pending') throw new Error('日志状态不允许审核')
    if (decision === 'reject' && !comment.trim()) throw new Error('驳回必须填写操作意见')
    const current = row.entries[row.entries.length - 1]
    current.status = decision === 'approve' ? 'approved' : 'rejected'
    current.reviewComment = comment.trim()
    current.reviewedAt = now()
    current.reviewerName = '监理部'
    row.status = current.status
    writeLocal(rows)
    return
  }
  await apiPost<void>('/api/worklog/review', { id: Number(id), decision, comment })
}

/** 表单图片统一转成真实文件：新选的是 data URL，历史图片要先从服务器取回字节。 */
async function buildForm(draft: WorkLogDraft, kind?: LogKind, tenderId?: number): Promise<FormData> {
  const form = new FormData()
  if (kind) form.append('kind', kind)
  if (tenderId != null) form.append('tenderId', String(tenderId))
  form.append('content', draft.content)
  for (const [index, image] of draft.images.entries()) {
    const name = image.name || image.fileName || `日志图片_${index + 1}.jpg`
    form.append('files', await imageToFile(image, name))
  }
  return form
}

async function imageToFile(image: WorkLogImage, name: string): Promise<File> {
  if (image.url.startsWith('data:')) return dataUrlToFile(image.url, name)
  const response = await fetch(imageUrl(image))
  if (!response.ok) throw new Error('历史图片读取失败，请重新选择或重新上传图片')
  const blob = await response.blob()
  if (blob.size === 0 || !blob.type.startsWith('image/')) {
    throw new Error('历史图片读取失败，请重新选择或重新上传图片')
  }
  return new File([blob], name, { type: blob.type })
}

function dataUrlToFile(dataUrl: string, name: string): File {
  const parts = dataUrl.split(',')
  if (parts.length < 2) return new File([], name, { type: 'image/jpeg' })
  const mime = /data:(image\/[a-z+]+);base64/i.exec(parts[0])?.[1] ?? 'image/jpeg'
  const binary = atob(parts[1])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new File([bytes], name, { type: mime })
}

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

function newLocalEntry(round: number, draft: WorkLogDraft, timestamp: string): LocalEntry {
  return {
    id: `${Date.now()}-${round}`,
    round,
    content: draft.content.trim(),
    status: 'pending',
    submitTime: timestamp,
    reviewerName: '',
    reviewComment: '',
    reviewedAt: '',
    images: draft.images,
  }
}

function readAll(): LocalLog[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalize).filter((row): row is LocalLog => row !== null)
  } catch {
    return []
  }
}

function normalize(value: unknown): LocalLog | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Partial<LocalLog> & Partial<LegacyLog>
  if (row.kind !== 'construction' && row.kind !== 'supervision') return null
  if (typeof row.id !== 'string' || typeof row.content !== 'string') return null
  if (Array.isArray(row.entries)) {
    return {
      id: row.id,
      kind: row.kind,
      tenderId: typeof row.tenderId === 'number' ? row.tenderId : 2,
      serialNo: typeof row.serialNo === 'number' ? row.serialNo : 1,
      status: row.status ?? 'pending',
      reporterName: row.reporterName ?? row.author ?? '现场人员',
      submitTime: row.submitTime ?? row.createdAt ?? now(),
      entries: row.entries,
    }
  }
  const timestamp = row.createdAt ?? now()
  return {
    id: row.id,
    kind: row.kind,
    tenderId: typeof row.tenderId === 'number' ? row.tenderId : 2,
    serialNo: 1,
    status: row.status ?? 'pending',
    reporterName: row.author ?? '现场人员',
    submitTime: timestamp,
    entries: [{
      id: row.id,
      round: 1,
      content: row.content,
      status: row.status ?? 'pending',
      submitTime: timestamp,
      reviewerName: '',
      reviewComment: row.reviewComment ?? '',
      reviewedAt: row.reviewedAt ?? '',
      images: row.images ?? [],
    }],
  }
}

function readLocal(kind: LogKind): LocalLog[] {
  return readAll().filter((row) => row.kind === kind)
}

function writeLocal(rows: LocalLog[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
  } catch {
    throw new Error('保存失败，请检查浏览器存储设置')
  }
}

function toItem(row: LocalLog): WorkLogItem {
  const first = row.entries[0]
  const latest = row.entries[row.entries.length - 1]
  return {
    id: row.id,
    kind: row.kind,
    tenderId: row.tenderId,
    serialNo: row.serialNo,
    status: row.status,
    content: first?.content ?? '',
    reporterName: row.reporterName,
    submitTime: row.submitTime,
    reviewedAt: latest?.reviewedAt ?? '',
    reviewComment: latest?.reviewComment ?? '',
    entryCount: row.entries.length,
    imageList: first?.images ?? [],
  }
}

function toEntry(entry: LocalEntry): WorkLogEntry {
  return {
    id: entry.id,
    round: entry.round,
    content: entry.content,
    status: entry.status,
    submitTime: entry.submitTime,
    reviewerName: entry.reviewerName,
    reviewComment: entry.reviewComment,
    reviewedAt: entry.reviewedAt,
    images: entry.images,
  }
}

/** 取图片可访问地址。 */
export function imageUrl(image: WorkLogImage): string {
  return image.fileName ? apiFileUrl(image.fileName) : image.url
}
