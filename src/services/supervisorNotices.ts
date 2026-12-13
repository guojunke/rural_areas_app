/**
 * 监理通知单数据层（独立功能、独立数据表）。
 *
 * 真实登录走后端 /api/supervisorNotice；演示登录使用独立 localStorage 表 biyang.supervisor.notices.v2。
 * 流程：监理发起 → 施工单位回复 → 监理通过/驳回 → 驳回后原回复人重新回复。
 */
import { assetUrl } from '../constant/business'
import { readAuthUser } from './auth'
import { apiFileUrl, apiGet, apiPost, apiUpload } from './apiClient'
import { compressImage, MAX_IMAGE_SIZE } from './imageFiles'

export type NoticeId = number | string
export type NoticeStatus = 'pending' | 'replied' | 'approved' | 'rejected'
export type NoticePhase = 'issue' | 'reply'

export type NoticeImage = {
  id?: string
  name: string
  url: string
  fileName?: string
}

export type NoticeItem = {
  id: NoticeId
  serialNo: number
  tenderId?: number
  title: string
  status: NoticeStatus
  content: string
  issuerName: string
  submitTime: string
  reviewedAt: string
  reviewComment: string
  entryCount: number
  imageList: NoticeImage[]
}

export type NoticeEntry = {
  id: NoticeId
  round: number
  phase: NoticePhase
  content: string
  status: NoticeStatus
  submitTime: string
  userName: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: NoticeImage[]
}

export type NoticeDetail = {
  id: NoticeId
  serialNo: number
  title: string
  status: NoticeStatus
  issuerName: string
  submitTime: string
  entries: NoticeEntry[]
}

export type NoticePermissions = {
  canIssue: boolean
  canReply: boolean
  canReview: boolean
}

export type NoticePage = {
  dataList: NoticeItem[]
  total: number
}

export type NoticeDraft = {
  title: string
  content: string
  images: NoticeImage[]
}

export type NoticeReplyDraft = {
  content: string
  images: NoticeImage[]
}

export type NoticeCounts = Record<NoticeStatus | 'all' | 'todo', number>

export const NOTICE_STATUS_LABELS: Record<NoticeStatus, string> = {
  pending: '待回复',
  replied: '待审核',
  approved: '已通过',
  rejected: '已驳回',
}

export const NOTICE_PHASE_LABELS: Record<NoticePhase, string> = {
  issue: '监理发起',
  reply: '施工单位回复',
}

export const MAX_NOTICE_IMAGE_COUNT = 9

const STORAGE_KEY = 'biyang.supervisor.notices.v2'

export function canIssueNotice(permissions: NoticePermissions): boolean {
  return permissions.canIssue
}

export function canReplyNotice(permissions: NoticePermissions): boolean {
  return permissions.canReply
}

export function canReviewNotice(permissions: NoticePermissions): boolean {
  return permissions.canReview
}

/** 处理选中的图片：压缩后转成本地预览数据。 */
export async function prepareNoticeImages(files: File[]): Promise<NoticeImage[]> {
  const urls = await Promise.all(files.map(compressImage))
  return urls.map((url, index) => ({
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: files[index].name || `现场图片_${index + 1}.jpg`,
    url,
  }))
}

/** 校验选中的图片文件。 */
export function validateNoticeImages(files: File[], currentCount: number): string {
  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length === 0) return '请选择图片文件'
  if (images.some((file) => file.size > MAX_IMAGE_SIZE)) return '单张图片不能超过 10 MB'
  if (currentCount >= MAX_NOTICE_IMAGE_COUNT) return `最多上传 ${MAX_NOTICE_IMAGE_COUNT} 张图片`
  return ''
}

/** 演示登录的角色推断：真实登录以后端权限为准。 */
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

/** 取权限。 */
export async function fetchNoticePermissions(demo: boolean): Promise<NoticePermissions> {
  if (demo) {
    const roleId = demoRoleId()
    return {
      canIssue: roleId === 4,
      canReply: roleId === 3,
      canReview: roleId === 4,
    }
  }
  return apiGet<NoticePermissions>('/api/supervisorNotice/permissions')
}

/** 取可见通知单（逐页读完服务端数据）。 */
export async function listAllNotices(
  demo: boolean,
  roleId?: number,
  tenderId?: number,
): Promise<NoticePage> {
  const role = roleId ?? (demo ? demoRoleId() : undefined)
  if (demo) {
    const rows = sortByLatest(readAll()
      .filter((row) => tenderId == null || row.tenderId === tenderId)
      .filter((row) => role !== 2 || row.status === 'approved')
      .map(toItem))
    return { dataList: rows, total: rows.length }
  }
  const pageSize = 200
  const dataList: NoticeItem[] = []
  const seen = new Set<string>()
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY
  while (dataList.length < total) {
    const page = await apiGet<NoticePage>('/api/supervisorNotice/list', { tenderId, pageNum, pageSize })
    const fresh = page.dataList.filter((row) => !seen.has(String(row.id)))
    if (fresh.length === 0) break
    fresh.forEach((row) => seen.add(String(row.id)))
    dataList.push(...fresh)
    total = page.total
    if (page.dataList.length === 0) break
    pageNum += 1
  }
  const visible = dataList
    .filter((row) => tenderId == null || row.tenderId == null || row.tenderId === tenderId)
    .filter((row) => role !== 2 || row.status === 'approved')
  return { dataList: sortByLatest(visible), total: visible.length }
}

/** 取待我审核列表。 */
export async function listReviewNotices(demo: boolean): Promise<NoticePage> {
  if (demo) {
    const roleId = demoRoleId()
    if (roleId !== 4) return { dataList: [], total: 0 }
    const rows = sortByLatest(readAll().filter((row) => row.status === 'replied').map(toItem))
    return { dataList: rows, total: rows.length }
  }
  return apiGet<NoticePage>('/api/supervisorNotice/reviewList', { pageNum: 1, pageSize: 200 })
}

/** 取通知单详情。 */
export async function fetchNoticeDetail(demo: boolean, id: NoticeId): Promise<NoticeDetail> {
  if (demo) {
    const row = readAll().find((item) => item.id === String(id))
    if (!row) throw new Error('通知单不存在')
    if (demoRoleId() === 2 && row.status !== 'approved') throw new Error('无权查看该通知单')
    return toDetail(row)
  }
  return apiGet<NoticeDetail>('/api/supervisorNotice/detail', { id: Number(id) })
}

/** 监理发起通知单。 */
export async function issueNotice(
  demo: boolean,
  draft: NoticeDraft,
  tenderId?: number,
): Promise<NoticeId> {
  if (demo) {
    const roleId = demoRoleId()
    if (roleId !== 4) throw new Error('只有监理可以发起通知单')
    const timestamp = now()
    const row: LocalNotice = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      serialNo: readAll().reduce((max, item) => Math.max(max, item.serialNo), 0) + 1,
      tenderId,
      title: draft.title.trim(),
      issuerName: readAuthUser()?.displayName ?? '项目监理部',
      status: 'pending',
      lastSubmitAt: timestamp,
      entries: [newEntry(1, 'issue', draft.content, draft.images, timestamp, rowIssuer())],
    }
    writeAll([row, ...readAll()])
    return row.id
  }
  const form = await buildNoticeForm({
    title: draft.title,
    content: draft.content,
    ...(tenderId != null ? { tenderId: String(tenderId) } : {}),
  }, draft.images)
  const data = await apiUpload<{ id: number }>('/api/supervisorNotice/issue', form)
  return data.id
}

/** 施工单位回复；驳回后重新回复走同一入口。 */
export async function replyNotice(
  demo: boolean,
  id: NoticeId,
  draft: NoticeReplyDraft,
  resubmit: boolean,
): Promise<void> {
  if (demo) {
    const roleId = demoRoleId()
    if (roleId !== 3) throw new Error('只有施工单位可以回复通知单')
    const rows = readAll()
    const row = rows.find((item) => item.id === String(id))
    if (!row || (resubmit ? row.status !== 'rejected' : row.status !== 'pending')) {
      throw new Error('通知单状态不允许回复')
    }
    if (!draft.content.trim()) throw new Error('请填写回复内容')
    const timestamp = now()
    const round = row.entries.reduce((max, entry) => Math.max(max, entry.round), 0) + 1
    row.entries.push(newEntry(round, 'reply', draft.content, draft.images, timestamp, rowReplier()))
    row.status = 'replied'
    row.lastSubmitAt = timestamp
    writeAll(rows)
    return
  }
  const form = await buildNoticeForm({ id: String(id), content: draft.content }, draft.images)
  await apiUpload<void>(resubmit ? '/api/supervisorNotice/resubmit' : '/api/supervisorNotice/reply', form)
}

/** 监理通过或驳回；驳回必须填写操作意见。 */
export async function reviewNotice(
  demo: boolean,
  id: NoticeId,
  decision: 'approve' | 'reject',
  comment: string,
): Promise<void> {
  if (demo) {
    const roleId = demoRoleId()
    if (roleId !== 4) throw new Error('无权审核通知单回复')
    if (decision === 'reject' && !comment.trim()) throw new Error('驳回必须填写操作意见')
    const rows = readAll()
    const row = rows.find((item) => item.id === String(id))
    if (!row || row.status !== 'replied') throw new Error('通知单状态不允许审核')
    const current = row.entries[row.entries.length - 1]
    current.status = decision === 'approve' ? 'approved' : 'rejected'
    current.reviewComment = comment.trim()
    current.reviewedAt = now()
    current.reviewerName = readAuthUser()?.displayName ?? '项目监理部'
    row.status = current.status
    writeAll(rows)
    return
  }
  await apiPost<void>('/api/supervisorNotice/review', { id: Number(id), decision, comment })
}

/** 通知单数量：演示用本地数据；真实登录由服务端返回。 */
export async function fetchNoticeCounts(demo: boolean): Promise<NoticeCounts> {
  if (demo) {
    const rows = readAll()
    return {
      all: rows.length,
      pending: rows.filter((row) => row.status === 'pending').length,
      replied: rows.filter((row) => row.status === 'replied').length,
      approved: rows.filter((row) => row.status === 'approved').length,
      rejected: rows.filter((row) => row.status === 'rejected').length,
      todo: rows.filter((row) => row.status === 'pending' || row.status === 'replied').length,
    }
  }
  try {
    const counts: NoticeCounts = {
      all: 0, pending: 0, replied: 0, approved: 0, rejected: 0, todo: 0,
    }
    const all = await listAllNotices(false)
    counts.all = all.dataList.length
    for (const row of all.dataList) {
      counts[row.status] += 1
      if (row.status === 'pending' || row.status === 'replied') counts.todo += 1
    }
    return counts
  } catch {
    return { all: 0, pending: 0, replied: 0, approved: 0, rejected: 0, todo: 0 }
  }
}

/** 当前账号的待办通知单数量：监理取待审核回复，施工单位取待回复通知单。 */
export async function fetchNoticePendingCount(
  demo: boolean,
  permissions: NoticePermissions,
  roleId?: number,
): Promise<number> {
  try {
    const role = roleId ?? (demo ? demoRoleId() : undefined)
    if (role === 2 || role === 1) return 0
    if (role === 4) {
      const page = await listReviewNotices(demo)
      return page.total
    }
    if (role === 3) {
      const page = await listAllNotices(demo, role)
      return page.dataList.filter((row) => row.status === 'pending').length
    }
    if (role !== undefined) return 0
    if (permissions.canReview) {
      const page = await listReviewNotices(demo)
      return page.total
    }
    if (permissions.canReply) {
      const page = await listAllNotices(demo)
      return page.dataList.filter((row) => row.status === 'pending').length
    }
    return 0
  } catch {
    return 0
  }
}

/** 取图片可访问地址。 */
export function noticeImageUrl(image: NoticeImage): string {
  return image.fileName ? apiFileUrl(image.fileName) : image.url
}

async function buildNoticeForm(fields: Record<string, string>, images: NoticeImage[]): Promise<FormData> {
  const form = new FormData()
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  for (const [index, image] of images.entries()) {
    const name = image.name || image.fileName || `现场图片_${index + 1}.jpg`
    form.append('files', await imageToFile(image, name))
  }
  return form
}

async function imageToFile(image: NoticeImage, name: string): Promise<File> {
  if (image.url.startsWith('data:')) return dataUrlToFile(image.url, name)
  const response = await fetch(noticeImageUrl(image))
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

function sortByLatest<T extends { serialNo: number; submitTime: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.submitTime.localeCompare(a.submitTime) || b.serialNo - a.serialNo)
}

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

function rowIssuer(): string {
  return readAuthUser()?.displayName ?? '项目监理部'
}

function rowReplier(): string {
  return readAuthUser()?.displayName ?? '标段一施工项目部'
}

function newEntry(round: number, phase: NoticePhase, content: string, images: NoticeImage[],
                  timestamp: string, userName: string): LocalEntry {
  return {
    id: `${Date.now()}-${round}`,
    round,
    phase,
    content: content.trim(),
    status: phase === 'issue' ? 'pending' : 'replied',
    submitTime: timestamp,
    userName,
    reviewerName: '',
    reviewComment: '',
    reviewedAt: '',
    images,
  }
}

type LocalEntry = {
  id: string
  round: number
  phase: NoticePhase
  content: string
  status: NoticeStatus
  submitTime: string
  userName: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: NoticeImage[]
}

type LocalNotice = {
  id: string
  serialNo: number
  tenderId?: number
  title: string
  issuerName: string
  status: NoticeStatus
  lastSubmitAt: string
  entries: LocalEntry[]
}

function image(name: string, storedPath: string): NoticeImage {
  return { id: name, name, url: assetUrl(storedPath) }
}

const SITE_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg'
const ROAD_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg'
const VIDEO_IMAGE = 'video/2026-11/6637f4756765135943eb770b36e70a52_9371a83ad76344e3a4c4b96a89e4a979.jpeg'

function seedNotices(): LocalNotice[] {
  const rows: LocalNotice[] = [
    {
      id: 'seed-road-compact', serialNo: 1, title: 'K0+120 段路基压实度整改通知',
      tenderId: 2,
      issuerName: '项目监理部', status: 'pending', lastSubmitAt: '2026-12-06 09:20:00',
      entries: [newEntry(1, 'issue', '巡查发现 K0+120～K0+180 段路基压实度抽检两点低于设计 93% 要求，请补压并复检。',
        [image('路基现场.jpg', ROAD_IMAGE)], '2026-12-06 09:20:00', '项目监理部')],
    },
    {
      id: 'seed-well-safety', serialNo: 2, title: '井1 施工现场临边防护整改通知',
      tenderId: 2,
      issuerName: '项目监理部', status: 'replied', lastSubmitAt: '2026-12-06 10:05:00',
      entries: [
        newEntry(1, 'issue', '机井作业区临边围挡缺失、警示标识不足，请当日完成围挡搭设与警示牌设置。',
          [image('作业区现场.jpg', VIDEO_IMAGE)], '2026-12-06 08:05:00', '项目监理部'),
        newEntry(2, 'reply', '已搭设临边围挡并设置警示牌，附现场照片，请监理复核。',
          [image('整改后.jpg', SITE_IMAGE)], '2026-12-06 10:05:00', '标段一施工项目部'),
      ],
    },
    {
      id: 'seed-road-drain', serialNo: 3, title: '路1 排水沟砌筑工艺调整通知',
      tenderId: 2,
      issuerName: '项目监理部', status: 'approved', lastSubmitAt: '2026-12-05 17:10:00',
      entries: [
        newEntry(1, 'issue', 'K0+300 右侧排水沟砌筑砂浆标号由 M7.5 调整为 M10，沟底纵坡不小于 0.3%。',
          [image('排水沟现场.jpg', SITE_IMAGE)], '2026-12-05 14:30:00', '项目监理部'),
        newEntry(2, 'reply', '已按 M10 砂浆交底并调整纵坡至 0.35%，首段 20m 砌筑完成。',
          [image('调整后.jpg', ROAD_IMAGE)], '2026-12-05 15:20:00', '标段一施工项目部'),
      ],
    },
    {
      id: 'seed-well-tube', serialNo: 4, title: '井1 井壁管安装垂直度整改通知',
      tenderId: 2,
      issuerName: '项目监理部', status: 'rejected', lastSubmitAt: '2026-12-03 16:25:00',
      entries: [
        newEntry(1, 'issue', '井壁管安装垂直度偏差超出允许范围，请校正并重新测定。',
          [image('井管安装.jpg', SITE_IMAGE)], '2026-12-03 09:00:00', '项目监理部'),
        newEntry(2, 'reply', '已调整井管位置，现场照片见附件。',
          [image('调整现场.jpg', VIDEO_IMAGE)], '2026-12-03 14:50:00', '标段一施工项目部'),
      ],
    },
  ]
  rows[2].entries[1].status = 'approved'
  rows[2].entries[1].reviewerName = '项目监理部'
  rows[2].entries[1].reviewComment = '整改符合要求，予以通过。'
  rows[2].entries[1].reviewedAt = '2026-12-05 17:10:00'
  rows[3].entries[1].status = 'rejected'
  rows[3].entries[1].reviewerName = '项目监理部'
  rows[3].entries[1].reviewComment = '回复缺少垂直度复测数据，请补充复测记录后重新回复。'
  rows[3].entries[1].reviewedAt = '2026-12-03 16:25:00'
  return rows
}

function isNotice(value: unknown): value is LocalNotice {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<LocalNotice>
  return typeof row.id === 'string'
    && typeof row.title === 'string'
    && typeof row.issuerName === 'string'
    && typeof row.lastSubmitAt === 'string'
    && typeof row.serialNo === 'number'
    && (row.status === 'pending' || row.status === 'replied'
      || row.status === 'approved' || row.status === 'rejected')
    && Array.isArray(row.entries)
}

function readAll(): LocalNotice[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = seedNotices()
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter(isNotice).map((row) => ({
        ...row,
        tenderId: typeof row.tenderId === 'number' ? row.tenderId : 2,
      }))
      : seedNotices()
  } catch {
    return seedNotices()
  }
}

function writeAll(rows: LocalNotice[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
  } catch {
    throw new Error('保存失败，请检查浏览器存储设置')
  }
}

function toItem(row: LocalNotice): NoticeItem {
  const first = row.entries[0]
  const latest = row.entries[row.entries.length - 1]
  return {
    id: row.id,
    serialNo: row.serialNo,
    tenderId: row.tenderId,
    title: row.title,
    status: row.status,
    content: first?.content ?? '',
    issuerName: row.issuerName,
    submitTime: row.lastSubmitAt,
    reviewedAt: latest?.reviewedAt ?? '',
    reviewComment: latest?.reviewComment ?? '',
    entryCount: row.entries.length,
    imageList: first?.images ?? [],
  }
}

function toDetail(row: LocalNotice): NoticeDetail {
  return {
    id: row.id,
    serialNo: row.serialNo,
    title: row.title,
    status: row.status,
    issuerName: row.issuerName,
    submitTime: row.lastSubmitAt,
    entries: row.entries.map((entry) => ({
      ...entry,
      images: entry.images,
    })),
  }
}
