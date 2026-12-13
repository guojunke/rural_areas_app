/**
 * 工程量施工节点报验数据层。
 *
 * 真实登录使用独立 /api/nodeApproval 模块；演示登录沿用 localStorage。
 * 一个工程量节点可有多轮报验，latest status 决定当前节点是否通过。
 */
import { apiFileUrl, apiGet, apiPost, apiUpload } from './apiClient'
import { readAuthUser } from './auth'
import { compressImage, MAX_IMAGE_SIZE } from './imageFiles'
import { DB_DATA, alive } from '../constant/rural_areas-data'

export type NodeApprovalStatus = 'pending' | 'approved' | 'rejected'

export type NodeApprovalImage = {
  id?: string
  name: string
  url: string
  fileName?: string
}

export type NodeApprovalEntry = {
  id: string | number
  round: number
  content: string
  status: NodeApprovalStatus
  submitTime: string
  reporterName: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: NodeApprovalImage[]
}

export type NodeApprovalNode = {
  nodeKey: string
  nodeName: string
  entries: NodeApprovalEntry[]
}

export type NodeApprovalDetail = NodeApprovalNode & {
  engineeringId: number
  engineeringName: string
  tenderId: number
  tenderName: string
}

export type NodeApprovalDraft = {
  content: string
  images: NodeApprovalImage[]
}

export type NodeApprovalPermissions = {
  canSubmit: boolean
  canReview: boolean
}

export type NodeApprovalFlow = {
  engineeringId: number
  tenderId: number
  nodes: NodeApprovalNode[]
}

export type NodeApprovalListItem = {
  id: number
  engineeringId: number
  engineeringName: string
  tenderId: number
  tenderName: string
  nodeKey: string
  nodeName: string
  status: NodeApprovalStatus
  round: number
  content: string
  reporterName: string
  submitTime: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: NodeApprovalImage[]
}

type ApiPage<T> = {
  dataList: T[]
  total: number
}

type ApiListItem = {
  id: number
  proTypeId: number
  nodeKey: string
  nodeLabel: string
  status: NodeApprovalStatus
  round: number
  content: string
  reporterName: string
  tenderId: number
  tenderName: string
  submitTime: string
  reviewerName: string
  reviewComment: string
  reviewedAt: string
  images: ApiImage[]
}

type ApiImage = {
  fileName: string
  url: string
}

type ApiDetail = {
  proTypeId: number
  nodeKey: string
  nodeLabel: string
  status: NodeApprovalStatus
  tenderId: number
  tenderName: string
  submitTime: string
  entries: Array<{
    id: number
    round: number
    content: string
    status: NodeApprovalStatus
    submitTime: string
    reporterName: string
    reviewerName: string
    reviewComment: string
    reviewedAt: string
    images: ApiImage[]
  }>
}

export const NODE_APPROVAL_STATUS_LABELS: Record<NodeApprovalStatus, string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
}

const STORAGE_KEY = 'biyang.node.approval.flow.v1'

type LocalFlow = {
  engineeringId: number
  tenderId: number
  nodes: NodeApprovalNode[]
}

function demoRoleId(): number {
  const user = readAuthUser()
  if (typeof user?.roleId === 'number') return user.roleId
  const label = `${user?.displayName ?? ''}${user?.account ?? ''}`
  if (label.includes('监理')) return 4
  if (label.includes('施工')) return 3
  if (label.includes('业主')) return 2
  return 1
}

function now(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19)
}

function readLocal(engineeringId: number, tenderId: number): LocalFlow {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as LocalFlow[]
    const found = parsed.find((item) => item.engineeringId === engineeringId && item.tenderId === tenderId)
    return found ?? { engineeringId, tenderId, nodes: [] }
  } catch {
    return { engineeringId, tenderId, nodes: [] }
  }
}

function writeLocal(flow: LocalFlow): void {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as LocalFlow[]
    const rows = parsed.filter((item) => !(item.engineeringId === flow.engineeringId && item.tenderId === flow.tenderId))
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...rows, flow]))
  } catch {
    throw new Error('本地保存失败，请检查浏览器存储设置')
  }
}

function normalizeFlow(value: NodeApprovalFlow): NodeApprovalFlow {
  return {
    engineeringId: Number(value.engineeringId),
    tenderId: Number(value.tenderId),
    nodes: Array.isArray(value.nodes) ? value.nodes : [],
  }
}

function engineeringName(id: number): string {
  return alive(DB_DATA.project_type).find((row) => row.id === id)?.name ?? `工程量 ${id}`
}

function mapListItem(item: ApiListItem): NodeApprovalListItem {
  return {
      id: item.id,
      engineeringId: item.proTypeId,
      engineeringName: engineeringName(item.proTypeId),
      tenderId: item.tenderId,
      tenderName: item.tenderName,
      nodeKey: item.nodeKey,
      nodeName: item.nodeLabel,
      status: item.status,
      round: item.round,
      content: item.content,
      reporterName: item.reporterName,
      submitTime: item.submitTime,
      reviewerName: item.reviewerName,
      reviewComment: item.reviewComment,
      reviewedAt: item.reviewedAt,
      images: item.images.map((image) => ({
        name: image.fileName,
        fileName: image.fileName,
        url: apiFileUrl(image.fileName),
      })),
  }
}

/** 节点审批列表：真实登录走接口，演示模式不返回静态/本地模拟数据。 */
export async function listAllNodeApprovals(demo: boolean, tenderId: number): Promise<NodeApprovalListItem[]> {
  if (demo) throw new Error('演示模式暂无节点审批接口数据，请使用真实账号登录')
  const rows: NodeApprovalListItem[] = []
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY
  while (rows.length < total) {
    const page = await apiGet<ApiPage<ApiListItem>>('/api/nodeApproval/list', {
      tenderId,
      pageNum,
      pageSize: 100,
    })
    rows.push(...page.dataList.map(mapListItem))
    total = page.total
    if (page.dataList.length === 0) break
    pageNum += 1
  }
  return rows.sort((a, b) => b.submitTime.localeCompare(a.submitTime))
}

/** 节点审批详情：读取该工程量节点的完整多轮审批流程。 */
export async function fetchNodeApprovalDetail(
  demo: boolean,
  engineeringId: number,
  nodeKey: string,
): Promise<NodeApprovalDetail> {
  if (demo) throw new Error('演示模式暂无节点审批接口数据，请使用真实账号登录')
  const detail = await apiGet<ApiDetail>('/api/nodeApproval/detail', { proTypeId: engineeringId, nodeKey })
  return {
      engineeringId: detail.proTypeId,
      engineeringName: engineeringName(detail.proTypeId),
      tenderId: detail.tenderId,
      tenderName: detail.tenderName,
      nodeKey: detail.nodeKey,
      nodeName: detail.nodeLabel,
      entries: detail.entries.map((entry) => ({
        id: entry.id,
        round: entry.round,
        content: entry.content,
        status: entry.status,
        submitTime: entry.submitTime,
        reporterName: entry.reporterName,
        reviewerName: entry.reviewerName,
        reviewComment: entry.reviewComment,
        reviewedAt: entry.reviewedAt,
        images: entry.images.map((image) => ({
          name: image.fileName,
          fileName: image.fileName,
          url: apiFileUrl(image.fileName),
        })),
      })),
  }
}

/** 首页角标：监理待审核，施工单位被驳回待重新上报，业主不显示。 */
export async function fetchNodeApprovalTodoCount(
  demo: boolean,
  roleId: number | undefined,
  reporterName: string | undefined,
  tenderIds: number[],
): Promise<number> {
  if (roleId !== 3 && roleId !== 4) return 0
  const lists = await Promise.all(tenderIds.map((tenderId) => listAllNodeApprovals(demo, tenderId)))
  const rows = lists.flat()
  if (roleId === 4) return rows.filter((row) => row.status === 'pending').length
  return rows.filter((row) => row.status === 'rejected'
    && (reporterName ? row.reporterName === reporterName : true)).length
}

/** 获取某工程量的节点报验流程。 */
export async function fetchNodeApprovalFlow(
  demo: boolean,
  engineeringId: number,
  tenderId: number,
): Promise<NodeApprovalFlow> {
  if (demo) return readLocal(engineeringId, tenderId)
  const nodes: NodeApprovalNode[] = []
  let pageNum = 1
  let total = Number.POSITIVE_INFINITY
  while (nodes.length < total) {
    const page = await apiGet<ApiPage<ApiListItem>>('/api/nodeApproval/list', {
      tenderId,
      pageNum,
      pageSize: 100,
    })
    const current = page.dataList.filter((item) => item.proTypeId === engineeringId)
    for (const item of current) {
      const detail = await apiGet<ApiDetail>('/api/nodeApproval/detail', {
        proTypeId: engineeringId,
        nodeKey: item.nodeKey,
      })
      nodes.push({
        nodeKey: detail.nodeKey,
        nodeName: detail.nodeLabel,
        entries: detail.entries.map((entry) => ({
          id: entry.id,
          round: entry.round,
          content: entry.content,
          status: entry.status,
          submitTime: entry.submitTime,
          reporterName: entry.reporterName,
          reviewerName: entry.reviewerName,
          reviewComment: entry.reviewComment,
          reviewedAt: entry.reviewedAt,
          images: entry.images.map((image) => ({
            name: image.fileName,
            fileName: image.fileName,
            url: apiFileUrl(image.fileName),
          })),
        })),
      })
    }
    total = page.total
    if (page.dataList.length === 0) break
    pageNum += 1
  }
  return normalizeFlow({ engineeringId, tenderId, nodes })
}

/** 获取当前角色的报验/审批权限。 */
export async function fetchNodeApprovalPermissions(demo: boolean): Promise<NodeApprovalPermissions> {
  if (demo) {
    const roleId = demoRoleId()
    return { canSubmit: roleId === 3, canReview: roleId === 4 }
  }
  return apiGet<NodeApprovalPermissions>('/api/nodeApproval/permissions')
}

/** 施工单位报验；驳回后再次调用会追加一轮，不覆盖历史审批流程。 */
export async function submitNodeApproval(
  demo: boolean,
  engineeringId: number,
  tenderId: number,
  nodeKey: string,
  nodeName: string,
  draft: NodeApprovalDraft,
): Promise<void> {
  if (demo) {
    if (demoRoleId() !== 3) throw new Error('当前角色无权报验')
    const flow = readLocal(engineeringId, tenderId)
    let node = flow.nodes.find((item) => item.nodeKey === nodeKey)
    if (node) throw new Error('该节点已有报验流程，请重新报验')
    if (!node) {
      node = { nodeKey, nodeName, entries: [] }
      flow.nodes.push(node)
    }
    const round = node.entries.reduce((max, entry) => Math.max(max, entry.round), 0) + 1
    node.entries.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      round,
      content: draft.content.trim(),
      status: 'pending',
      submitTime: now(),
      reporterName: readAuthUser()?.displayName ?? '施工单位',
      reviewerName: '',
      reviewComment: '',
      reviewedAt: '',
      images: draft.images,
    })
    writeLocal(flow)
    return
  }

  const form = new FormData()
  form.append('proTypeId', String(engineeringId))
  form.append('nodeKey', nodeKey)
  form.append('content', draft.content)
  for (const [index, image] of draft.images.entries()) {
    form.append('files', await imageToFile(image, image.name || `节点报验_${index + 1}.jpg`))
  }
  await apiUpload<void>('/api/nodeApproval/submit', form)
}

/** 驳回后重新报验。 */
export async function resubmitNodeApproval(
  demo: boolean,
  engineeringId: number,
  tenderId: number,
  nodeKey: string,
  draft: NodeApprovalDraft,
): Promise<void> {
  if (demo) {
    if (demoRoleId() !== 3) throw new Error('当前角色无权报验')
    const flow = readLocal(engineeringId, tenderId)
    const node = flow.nodes.find((item) => item.nodeKey === nodeKey)
    const current = node?.entries[node.entries.length - 1]
    if (!node || current?.status !== 'rejected') throw new Error('节点报验状态不允许重新上报')
    const round = node.entries.reduce((max, entry) => Math.max(max, entry.round), 0) + 1
    node.entries.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      round,
      content: draft.content.trim(),
      status: 'pending',
      submitTime: now(),
      reporterName: readAuthUser()?.displayName ?? '施工单位',
      reviewerName: '',
      reviewComment: '',
      reviewedAt: '',
      images: draft.images,
    })
    writeLocal(flow)
    return
  }

  const form = new FormData()
  form.append('proTypeId', String(engineeringId))
  form.append('nodeKey', nodeKey)
  form.append('content', draft.content)
  for (const [index, image] of draft.images.entries()) {
    form.append('files', await imageToFile(image, image.name || `节点报验_${index + 1}.jpg`))
  }
  await apiUpload<void>('/api/nodeApproval/resubmit', form)
}

/** 监理审批或驳回。 */
export async function reviewNodeApproval(
  demo: boolean,
  engineeringId: number,
  nodeKey: string,
  decision: 'approve' | 'reject',
  comment: string,
): Promise<void> {
  if (demo) {
    if (demoRoleId() !== 4) throw new Error('当前角色无权审批')
    if (decision === 'reject' && !comment.trim()) throw new Error('驳回必须填写原因')
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]') as LocalFlow[]
    let changed = false
    for (const flow of parsed) {
      if (flow.engineeringId !== engineeringId) continue
      for (const node of flow.nodes) {
        if (node.nodeKey !== nodeKey) continue
        const entry = node.entries[node.entries.length - 1]
        if (!entry || entry.status !== 'pending') continue
        entry.status = decision === 'approve' ? 'approved' : 'rejected'
        entry.reviewComment = comment.trim()
        entry.reviewedAt = now()
        entry.reviewerName = readAuthUser()?.displayName ?? '监理'
        changed = true
      }
    }
    if (!changed) throw new Error('该报验已被处理')
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed))
    return
  }
  await apiPost<void>('/api/nodeApproval/review', {
    proTypeId: engineeringId,
    nodeKey,
    decision,
    comment,
  })
}

/** 处理待上传图片：压缩后转成预览数据。 */
export async function prepareNodeApprovalImages(files: File[]): Promise<NodeApprovalImage[]> {
  const urls = await Promise.all(files.map(compressImage))
  return urls.map((url, index) => ({
    id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: files[index].name || `节点报验_${index + 1}.jpg`,
    url,
  }))
}

/** 校验待上传图片。 */
export function validateNodeApprovalImages(files: File[], currentCount: number): string {
  const images = files.filter((file) => file.type.startsWith('image/'))
  if (images.length === 0) return '请选择图片文件'
  if (images.some((file) => file.size > MAX_IMAGE_SIZE)) return '单张图片不能超过 10 MB'
  if (currentCount >= 9) return '最多上传 9 张图片'
  return ''
}

async function imageToFile(image: NodeApprovalImage, name: string): Promise<File> {
  if (image.url.startsWith('data:')) {
    const response = await fetch(image.url)
    return new File([await response.blob()], name, { type: response.headers.get('Content-Type') ?? 'image/jpeg' })
  }
  const response = await fetch(image.url)
  if (!response.ok) throw new Error('历史图片读取失败，请重新选择图片')
  return new File([await response.blob()], name, { type: response.headers.get('Content-Type') ?? 'image/jpeg' })
}
