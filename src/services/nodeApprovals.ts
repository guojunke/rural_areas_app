/**
 * 监理施工关键节点审批数据层。
 *
 * 一条申报 = 施工单位对某个工程量关键节点的上报（文字说明 + 现场图片）。
 * 状态：pending（待审批）→ approved（通过）/ rejected（驳回）→ 重新上报回到 pending。
 * 权限：当前全部角色可见可操作，canApprove/canResubmit 为后续角色数据接入预留。
 */
import { assetUrl } from '../constant/business'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected'
export type ApprovalImage = { id: string; name: string; url: string }

export type NodeApproval = {
  id: string
  engineeringId: number
  engineeringName: string
  engineeringType: string
  tenderName: string
  nodeName: string
  content: string
  images: ApprovalImage[]
  reporter: string
  createdAt: string
  updatedAt: string
  status: ApprovalStatus
  reviewComment: string
  reviewedAt: string
  reviewer: string
}

export type ApprovalDraft = {
  content: string
  images: ApprovalImage[]
}

const STORAGE_KEY = 'biyang.node.approvals.v1'

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
}

/** 后续接入角色数据后按 roleId 判断；当前全部显示 */
export function canApprove(): boolean { return true }
export function canResubmit(): boolean { return true }

function image(name: string, storedPath: string): ApprovalImage {
  return { id: name, name, url: assetUrl(storedPath) }
}

const SITE_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg'
const ROAD_IMAGE = 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg'
const VIDEO_IMAGE = 'video/2026-11/6637f4756765135943eb770b36e70a52_9371a83ad76344e3a4c4b96a89e4a979.jpeg'

/** 首次进入时播种：关联库内真实工程量（井1 / 路1）与标段一 */
function seedApprovals(): NodeApproval[] {
  return [
    {
      id: 'seed-road-brace',
      engineeringId: 3,
      engineeringName: '路1',
      engineeringType: 'ROAD',
      tenderName: '标段一',
      nodeName: '路基支撑搭设',
      content: 'K0+000～K0+320 段路基支撑已按设计图纸搭设完成，支撑间距 1.2m，经自检垂直度与稳定性符合要求，申请监理验收并进入下道工序。',
      images: [image('支撑现场.jpg', SITE_IMAGE), image('路基全景.jpg', ROAD_IMAGE)],
      reporter: '标段一施工项目部',
      createdAt: '2026-12-06 08:40:00',
      updatedAt: '2026-12-06 08:40:00',
      status: 'pending',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-well-borehole',
      engineeringId: 2,
      engineeringName: '井1',
      engineeringType: 'WELL',
      tenderName: '标段一',
      nodeName: '钻孔成孔',
      content: '机井钻孔已终孔，孔深 52m，孔径符合设计 300mm 要求，孔斜度与泥浆指标已记录，随附现场成孔照片，申请隐蔽工程验收。',
      images: [image('成孔现场.jpg', VIDEO_IMAGE)],
      reporter: '标段一施工项目部',
      createdAt: '2026-12-05 15:20:00',
      updatedAt: '2026-12-05 15:20:00',
      status: 'pending',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-road-roadbed',
      engineeringId: 3,
      engineeringName: '路1',
      engineeringType: 'ROAD',
      tenderName: '标段一',
      nodeName: '路床整形',
      content: '路床整形完成，压实度检测 3 点均 ≥ 93%，平整度、横坡满足规范要求，申请监理抽检。',
      images: [image('路床检测.jpg', ROAD_IMAGE)],
      reporter: '标段一施工项目部',
      createdAt: '2026-12-05 10:05:00',
      updatedAt: '2026-12-05 10:05:00',
      status: 'pending',
      reviewComment: '',
      reviewedAt: '',
      reviewer: '',
    },
    {
      id: 'seed-well-tubing',
      engineeringId: 2,
      engineeringName: '井1',
      engineeringType: 'WELL',
      tenderName: '标段一',
      nodeName: '下管安装',
      content: '井管下放完成，滤水管位置与含水层对应，接管密封良好，申请进入填砾工序。',
      images: [image('下管现场.jpg', SITE_IMAGE)],
      reporter: '标段一施工项目部',
      createdAt: '2026-12-03 09:30:00',
      updatedAt: '2026-12-04 10:12:00',
      status: 'approved',
      reviewComment: '井管规格与下放深度复核无误，同意进入下道工序。',
      reviewedAt: '2026-12-04 10:12:00',
      reviewer: '监理部',
    },
    {
      id: 'seed-road-packing',
      engineeringId: 3,
      engineeringName: '路1',
      engineeringType: 'ROAD',
      tenderName: '标段一',
      nodeName: '基层铺设',
      content: '水泥稳定碎石基层首段试铺完成，厚度 18cm，申请监理验收。',
      images: [image('基层试铺.jpg', VIDEO_IMAGE)],
      reporter: '标段一施工项目部',
      createdAt: '2026-12-02 14:00:00',
      updatedAt: '2026-12-03 09:15:00',
      status: 'rejected',
      reviewComment: '缺少压实度检测报告与试验段总结，补齐资料后重新上报。',
      reviewedAt: '2026-12-03 09:15:00',
      reviewer: '监理部',
    },
  ]
}

function isApproval(value: unknown): value is NodeApproval {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<NodeApproval>
  return typeof row.id === 'string'
    && typeof row.engineeringName === 'string'
    && typeof row.tenderName === 'string'
    && typeof row.nodeName === 'string'
    && typeof row.content === 'string'
    && typeof row.reporter === 'string'
    && typeof row.createdAt === 'string'
    && typeof row.updatedAt === 'string'
    && (row.status === 'pending' || row.status === 'approved' || row.status === 'rejected')
    && Array.isArray(row.images)
    && typeof row.reviewComment === 'string'
    && typeof row.reviewedAt === 'string'
    && typeof row.reviewer === 'string'
}

function readAll(): NodeApproval[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = seedApprovals()
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isApproval) : seedApprovals()
  } catch {
    return seedApprovals()
  }
}

function writeAll(rows: NodeApproval[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows))
    return true
  } catch {
    return false
  }
}

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

/** 全部申报，按上报时间倒序 */
export function listNodeApprovals(): NodeApproval[] {
  return readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** 各状态数量，供筛选标签与首页待办角标使用 */
export function countNodeApprovals(): Record<ApprovalStatus | 'all', number> {
  const rows = readAll()
  return {
    all: rows.length,
    pending: rows.filter((row) => row.status === 'pending').length,
    approved: rows.filter((row) => row.status === 'approved').length,
    rejected: rows.filter((row) => row.status === 'rejected').length,
  }
}

/** 通过或驳回；驳回原因必填；仅待审批可操作 */
export function reviewNodeApproval(
  id: string,
  decision: 'approve' | 'reject',
  comment: string,
  reviewer: string,
): boolean {
  const rows = readAll()
  const target = rows.find((row) => row.id === id)
  if (!target || target.status !== 'pending') return false
  if (decision === 'reject' && !comment.trim()) return false
  target.status = decision === 'approve' ? 'approved' : 'rejected'
  target.reviewComment = comment.trim()
  target.reviewedAt = now()
  target.reviewer = reviewer
  target.updatedAt = target.reviewedAt
  return writeAll(rows)
}

/** 驳回后重新上报：可修改文字与图片，状态回到待审批，清空上次审核记录 */
export function resubmitNodeApproval(id: string, draft: ApprovalDraft, reporter: string): boolean {
  const rows = readAll()
  const target = rows.find((row) => row.id === id)
  if (!target || target.status !== 'rejected') return false
  target.content = draft.content.trim()
  target.images = draft.images
  target.reporter = reporter
  target.status = 'pending'
  target.reviewComment = ''
  target.reviewedAt = ''
  target.reviewer = ''
  target.createdAt = now()
  target.updatedAt = target.createdAt
  return writeAll(rows)
}
