/**
 * 施工日志 / 监理日志本地数据层：两类日志共用同一套结构与状态流转。
 *
 * 状态：pending（待审核）→ approved（通过）/ rejected（驳回）→ 重新上报回到 pending。
 * 权限：当前全部角色可见可操作，canReview/canSubmit 为后续角色数据接入预留。
 */
export type LogKind = 'construction' | 'supervision'
export type LogStatus = 'pending' | 'approved' | 'rejected'
export type WorkLogImage = { id: string; name: string; url: string }

export type WorkLog = {
  id: string
  kind: LogKind
  title: string
  content: string
  images: WorkLogImage[]
  author: string
  createdAt: string
  updatedAt: string
  status: LogStatus
  reviewComment: string
  reviewedAt: string
}

export type WorkLogDraft = {
  title: string
  content: string
  images: WorkLogImage[]
  author: string
}

const STORAGE_KEY = 'biyang.work.logs.v1'

export const LOG_KIND_LABELS: Record<LogKind, string> = {
  construction: '施工日志',
  supervision: '监理日志',
}

export const LOG_STATUS_LABELS: Record<LogStatus, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
}

/** 后续接入角色数据后在这里按 roleId 判断；当前全部显示 */
export function canReview(): boolean { return true }
export function canSubmit(): boolean { return true }

function isWorkLog(value: unknown): value is WorkLog {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<WorkLog>
  return typeof row.id === 'string'
    && (row.kind === 'construction' || row.kind === 'supervision')
    && typeof row.title === 'string'
    && typeof row.content === 'string'
    && typeof row.author === 'string'
    && typeof row.createdAt === 'string'
    && typeof row.updatedAt === 'string'
    && (row.status === 'pending' || row.status === 'approved' || row.status === 'rejected')
    && Array.isArray(row.images)
    && typeof row.reviewComment === 'string'
    && typeof row.reviewedAt === 'string'
}

function readAll(): WorkLog[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isWorkLog) : []
  } catch {
    return []
  }
}

function writeAll(logs: WorkLog[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(logs))
    return true
  } catch {
    return false
  }
}

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

/** 读取某一类日志，按上报时间倒序 */
export function listWorkLogs(kind: LogKind): WorkLog[] {
  return readAll()
    .filter((log) => log.kind === kind)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** 新建上报：进入待审核 */
export function createWorkLog(kind: LogKind, draft: WorkLogDraft): WorkLog | null {
  const timestamp = now()
  const log: WorkLog = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    title: draft.title.trim(),
    content: draft.content.trim(),
    images: draft.images,
    author: draft.author,
    createdAt: timestamp,
    updatedAt: timestamp,
    status: 'pending',
    reviewComment: '',
    reviewedAt: '',
  }
  const logs = readAll()
  logs.unshift(log)
  return writeAll(logs) ? log : null
}

/** 审核通过或驳回；驳回原因必填 */
export function reviewWorkLog(
  kind: LogKind,
  id: string,
  decision: 'approve' | 'reject',
  comment = '',
): boolean {
  const logs = readAll()
  const target = logs.find((log) => log.kind === kind && log.id === id)
  if (!target || target.status !== 'pending') return false
  if (decision === 'reject' && !comment.trim()) return false
  target.status = decision === 'approve' ? 'approved' : 'rejected'
  target.reviewComment = decision === 'approve' ? '' : comment.trim()
  target.reviewedAt = now()
  target.updatedAt = target.reviewedAt
  return writeAll(logs)
}

/** 驳回后重新上报：可修改文字与图片，状态回到待审核 */
export function resubmitWorkLog(kind: LogKind, id: string, draft: WorkLogDraft): boolean {
  const logs = readAll()
  const target = logs.find((log) => log.kind === kind && log.id === id)
  if (!target || target.status !== 'rejected') return false
  target.title = draft.title.trim()
  target.content = draft.content.trim()
  target.images = draft.images
  target.status = 'pending'
  target.reviewComment = ''
  target.reviewedAt = ''
  target.updatedAt = now()
  return writeAll(logs)
}
