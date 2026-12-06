/**
 * 监理通知单数据层。
 *
 * 流程：监理发起（文字 + 图片）→ 施工单位执行并回复（文字 + 图片）
 *      → 监理通过 / 驳回（驳回原因必填）→ 驳回后施工单位重新回复。
 * 状态：pending（待回复）→ replied（待审核）→ approved / rejected → 重新回复回到 replied。
 * 权限：当前全部角色可见可操作，canIssue/canReply/canReviewNotice/canDeleteNotice
 *      为后续接入角色数据预留；业主角色可删除通知单。
 */
import { assetUrl } from '../constant/business'

export type NoticeStatus = 'pending' | 'replied' | 'approved' | 'rejected'
export type NoticeImage = { id: string; name: string; url: string }

export type SupervisorNotice = {
  id: string
  title: string
  content: string
  images: NoticeImage[]
  engineeringId: number | null
  engineeringName: string
  tenderName: string
  issuer: string
  createdAt: string
  updatedAt: string
  status: NoticeStatus
  replyContent: string
  replyImages: NoticeImage[]
  replier: string
  repliedAt: string
  reviewComment: string
  reviewedAt: string
  reviewer: string
}

export type NoticeDraft = {
  title: string
  content: string
  images: NoticeImage[]
  issuer: string
}

export type NoticeReplyDraft = {
  content: string
  images: NoticeImage[]
  replier: string
}

const STORAGE_KEY = 'biyang.supervisor.notices.v1'

export const NOTICE_STATUS_LABELS: Record<NoticeStatus, string> = {
  pending: '待回复',
  replied: '待审核',
  approved: '已通过',
  rejected: '已驳回',
}

/** 后续接入角色数据后按 roleId 判断；当前全部显示 */
export function canIssue(): boolean { return true }
export function canReply(): boolean { return true }
export function canReviewNotice(): boolean { return true }
/** 业主角色可删除；当前全部可操作 */
export function canDeleteNotice(): boolean { return true }

function image(name: string, storedPath: string): NoticeImage {
  return { id: name, name, url: assetUrl(storedPath) }
}

const SITE_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg'
const ROAD_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg'
const VIDEO_IMAGE = 'video/2026-11/6637f4756765135943eb770b36e70a52_9371a83ad76344e3a4c4b96a89e4a979.jpeg'

/** 首次进入时播种：覆盖四种状态，关联库内真实工程量（井1 / 路1）与标段一 */
function seedNotices(): SupervisorNotice[] {
  return [
    {
      id: 'seed-notice-road-compact',
      title: 'K0+120 段路基压实度整改通知',
      content: '巡查发现 K0+120～K0+180 段路基压实度抽检两点低于设计 93% 要求，请施工单位立即补压并复检，复检合格前不得进入下道基层工序，整改结果以文字说明和现场照片回复本通知单。',
      images: [image('路基现场.jpg', ROAD_IMAGE), image('压实检测.jpg', SITE_IMAGE)],
      engineeringId: 3,
      engineeringName: '路1',
      tenderName: '标段一',
      issuer: '项目监理部',
      createdAt: '2026-12-06 09:20:00',
      updatedAt: '2026-12-06 09:20:00',
      status: 'pending',
      replyContent: '',
      replyImages: [],
      replier: '',
      repliedAt: '',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-notice-well-safety',
      title: '井1 施工现场临边防护整改通知',
      content: '机井作业区临边围挡缺失、警示标识不足，存在坠落风险。请于当日完成围挡搭设与警示牌设置，并将整改前后照片随回复一并报送。',
      images: [image('作业区现场.jpg', VIDEO_IMAGE)],
      engineeringId: 2,
      engineeringName: '井1',
      tenderName: '标段一',
      issuer: '项目监理部',
      createdAt: '2026-12-06 08:05:00',
      updatedAt: '2026-12-06 08:05:00',
      status: 'pending',
      replyContent: '',
      replyImages: [],
      replier: '',
      repliedAt: '',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-notice-road-drain',
      title: '路1 排水沟砌筑工艺调整通知',
      content: '根据近期降雨情况，K0+300 右侧排水沟砌筑砂浆标号由 M7.5 调整为 M10，沟底纵坡不小于 0.3%，请按调整后工艺组织施工并回复落实情况。',
      images: [image('排水沟现场.jpg', SITE_IMAGE)],
      engineeringId: 3,
      engineeringName: '路1',
      tenderName: '标段一',
      issuer: '项目监理部',
      createdAt: '2026-12-05 14:30:00',
      updatedAt: '2026-12-05 17:10:00',
      status: 'replied',
      replyContent: '已按 M10 砂浆重新交底并调整沟底纵坡至 0.35%，首段 20m 砌筑完成，附现场照片与交底记录，请监理复核。',
      replyImages: [image('整改后现场.jpg', ROAD_IMAGE)],
      replier: '标段一施工项目部',
      repliedAt: '2026-12-05 17:10:00',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-notice-material',
      title: '进场材料报验资料补充通知',
      content: '本批水泥稳定碎石进场缺少厂家合格证与复试报告，请补齐资料后方可用于基层施工，并将报验资料扫描件随回复上传。',
      images: [image('材料堆放.jpg', VIDEO_IMAGE)],
      engineeringId: 3,
      engineeringName: '路1',
      tenderName: '标段一',
      issuer: '项目监理部',
      createdAt: '2026-12-04 10:15:00',
      updatedAt: '2026-12-04 16:40:00',
      status: 'approved',
      replyContent: '已补齐厂家合格证及第三方复试报告，复试结果满足设计要求，资料扫描件见附件图片。',
      replyImages: [image('报验资料.jpg', ROAD_IMAGE)],
      replier: '标段一施工项目部',
      repliedAt: '2026-12-04 15:20:00',
      reviewComment: '资料齐全、复试结果合格，同意用于基层施工。',
      reviewedAt: '2026-12-04 16:40:00',
      reviewer: '项目监理部',
    },
    {
      id: 'seed-notice-well-tube',
      title: '井1 井壁管安装垂直度整改通知',
      content: '井壁管安装垂直度偏差超出允许范围，请校正并重新测定，回复时说明校正措施并提供复测数据。',
      images: [image('井管安装.jpg', SITE_IMAGE)],
      engineeringId: 2,
      engineeringName: '井1',
      tenderName: '标段一',
      issuer: '项目监理部',
      createdAt: '2026-12-03 09:00:00',
      updatedAt: '2026-12-03 16:25:00',
      status: 'rejected',
      replyContent: '已调整井管位置，现场照片见附件。',
      replyImages: [image('调整现场.jpg', VIDEO_IMAGE)],
      replier: '标段一施工项目部',
      repliedAt: '2026-12-03 14:50:00',
      reviewComment: '回复缺少垂直度复测数据，无法判定是否合格，请补充复测记录与校正措施后重新回复。',
      reviewedAt: '2026-12-03 16:25:00',
      reviewer: '项目监理部',
    },
  ]
}

function isNotice(value: unknown): value is SupervisorNotice {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<SupervisorNotice>
  return typeof row.id === 'string'
    && typeof row.title === 'string'
    && typeof row.content === 'string'
    && typeof row.engineeringName === 'string'
    && typeof row.tenderName === 'string'
    && typeof row.issuer === 'string'
    && typeof row.createdAt === 'string'
    && typeof row.updatedAt === 'string'
    && (row.status === 'pending' || row.status === 'replied' || row.status === 'approved' || row.status === 'rejected')
    && Array.isArray(row.images)
    && Array.isArray(row.replyImages)
    && typeof row.replyContent === 'string'
    && typeof row.replier === 'string'
    && typeof row.repliedAt === 'string'
    && typeof row.reviewComment === 'string'
    && typeof row.reviewedAt === 'string'
    && typeof row.reviewer === 'string'
}

function readAll(): SupervisorNotice[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = seedNotices()
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isNotice) : seedNotices()
  } catch {
    return seedNotices()
  }
}

function writeAll(rows: SupervisorNotice[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
    return true
  } catch {
    return false
  }
}

/** 与种子数据一致的本地时间，保证新建记录排在列表最前 */
function now(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 全部通知单，按发起时间倒序 */
export function listSupervisorNotices(): SupervisorNotice[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** 各状态数量；todo 为待回复 + 待审核，供首页待办角标使用 */
export function countSupervisorNotices(): Record<NoticeStatus | 'all' | 'todo', number> {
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

/** 监理发起通知单：进入待回复 */
export function createSupervisorNotice(draft: NoticeDraft): SupervisorNotice | null {
  const timestamp = now()
  const notice: SupervisorNotice = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: draft.title.trim(),
    content: draft.content.trim(),
    images: draft.images,
    engineeringId: null,
    engineeringName: '',
    tenderName: '',
    issuer: draft.issuer,
    createdAt: timestamp,
    updatedAt: timestamp,
    status: 'pending',
    replyContent: '',
    replyImages: [],
    replier: '',
    repliedAt: '',
    reviewComment: '',
    reviewedAt: '',
    reviewer: '',
  }
  const rows = readAll()
  rows.unshift(notice)
  return writeAll(rows) ? notice : null
}

/**
 * 施工单位回复；驳回后重新回复走同一入口（resubmit = true）。
 * 提交后进入待审核，并清空上一次审核记录。
 */
export function replySupervisorNotice(id: string, draft: NoticeReplyDraft, resubmit = false): boolean {
  const rows = readAll()
  const target = rows.find((row) => row.id === id)
  if (!target) return false
  if (resubmit ? target.status !== 'rejected' : target.status !== 'pending') return false
  if (!draft.content.trim()) return false
  const timestamp = now()
  target.replyContent = draft.content.trim()
  target.replyImages = draft.images
  target.replier = draft.replier
  target.repliedAt = timestamp
  target.status = 'replied'
  target.reviewComment = ''
  target.reviewedAt = ''
  target.reviewer = ''
  target.updatedAt = timestamp
  return writeAll(rows)
}

/** 监理通过或驳回；驳回原因必填；仅待审核可操作 */
export function reviewSupervisorNotice(
  id: string,
  decision: 'approve' | 'reject',
  comment: string,
  reviewer: string,
): boolean {
  const rows = readAll()
  const target = rows.find((row) => row.id === id)
  if (!target || target.status !== 'replied') return false
  if (decision === 'reject' && !comment.trim()) return false
  target.status = decision === 'approve' ? 'approved' : 'rejected'
  target.reviewComment = comment.trim()
  target.reviewedAt = now()
  target.reviewer = reviewer
  target.updatedAt = target.reviewedAt
  return writeAll(rows)
}

/** 业主删除通知单，任何状态均可删除 */
export function deleteSupervisorNotice(id: string): boolean {
  const rows = readAll()
  const next = rows.filter((row) => row.id !== id)
  if (next.length === rows.length) return false
  return writeAll(next)
}
