/**
 * 工程详情统一更新服务：全站唯一调用 POST /api/projectType/update 的地方。
 *
 * 后端契约（本地 rural_areas 的 ProjectTypeUpdateRequest + 线上 8082 实测）：
 *   - application/json，全量字段（后端 updateById 会把缺失字段写成 null，因此每次必须提交完整行）：
 *       { id, type, name, standards, quantity, contractPrice, description,
 *         tenderId, projectId, dimension, longitude }
 *   - 本地源码 DTO 没有 dimension / longitude；线上版本扩展了这两个坐标字段
 *     （PC 原系统 ProjectTypeDialog 提交时带上，线上实测写入原样生效）。
 *   - 坐标语义：线上 dimension=经度、longitude=纬度；catalogApi 映射整树时交换成前端语义
 *     （row.longitude=经度、row.dimension=纬度），构造 payload 时必须交换回去。
 *   - 传 null 的字段后端不会更新（MyBatis-Plus 默认忽略 null），清空请传空字符串 ''。
 *
 * 图片不属于本接口：线上实测 update 会完全忽略 environmentImageList / drawingImageList，
 * 图片上传仍走 /api/projectType/uploadImages（见 engineeringImages.ts），按需求保持不变。
 *
 * 详情字段更新成功后 requestCatalogRefresh() 重拉整树，由服务器数据重建；
 * 位置更新仅即时同步运行时坐标，不触发整树刷新；不做本机持久化。
 */
import type { ProjectTypeRow } from '../constant/rural_areas-data'
import { apiPost, apiToken } from './apiClient'
import { getCatalogMeta, requestCatalogRefresh } from './catalogStore'
import type { GeoPosition } from './position'

/** 可编辑的详情字段；key 存在即表示要覆盖该字段（空字符串代表清空） */
export type EngineeringDetailsPatch = {
  name?: string
  type?: string
  standards?: string | null
  quantity?: string | null
  contractPrice?: number | null
  description?: string | null
}

export type EngineeringPatch = EngineeringDetailsPatch & {
  /** 传坐标表示写入；传 null 表示清空坐标 */
  position?: GeoPosition | null
}

/** 后端 update 请求体（全量） */
export type ProjectTypeUpdatePayload = {
  id: number
  type: string
  name: string
  standards: string | null
  quantity: string | null
  contractPrice: number | null
  description: string | null
  tenderId: number
  projectId: number
  /** 线上扩展：经度 */
  dimension: string | null
  /** 线上扩展：纬度 */
  longitude: string | null
}

/**
 * 由当前运行时行 + 局部 patch 构造全量 payload。
 * 导出便于验证脚本与后续模块直接复用，避免各处自行拼字段导致漏传被清空。
 */
export function buildUpdatePayload(row: ProjectTypeRow, patch: EngineeringPatch = {}): ProjectTypeUpdatePayload {
  const has = (key: keyof EngineeringDetailsPatch) => Object.prototype.hasOwnProperty.call(patch, key)

  // 前端 row.longitude=经度 / row.dimension=纬度 → 后端 dimension=经度 / longitude=纬度
  let backendLng: string | null = row.longitude
  let backendLat: string | null = row.dimension
  if (patch.position !== undefined) {
    backendLng = patch.position ? String(patch.position.lng) : ''
    backendLat = patch.position ? String(patch.position.lat) : ''
  }

  return {
    id: row.id,
    type: has('type') ? (patch.type ?? '') : row.type,
    name: has('name') ? (patch.name ?? '') : row.name,
    standards: has('standards') ? (patch.standards ?? null) : (row.standards ?? null),
    quantity: has('quantity') ? (patch.quantity ?? null) : (row.quantity ?? null),
    contractPrice: has('contractPrice') ? (patch.contractPrice ?? null) : (row.contract_price ?? null),
    description: has('description') ? (patch.description ?? null) : (row.description ?? null),
    tenderId: row.tender_id,
    projectId: row.project_id,
    dimension: backendLng,
    longitude: backendLat,
  }
}

/** 只有真实登录且服务器目录数据可用时才允许更新；演示/回落态一律禁用 */
export function canEditEngineering(): boolean {
  return Boolean(apiToken()) && getCatalogMeta().mode === 'live'
}

type Notice = { text: string; ok: boolean }

/**
 * 更新成功后 CatalogProvider 会用 key={version} 重挂载路由子树，组件内 state 会丢失。
 * 这里只暂存一句纯文本结果（不存任何业务数据、不写 localStorage），由新挂载的页面消费一次。
 */
let pendingNotice: Notice | null = null

export function consumeEngineeringNotice(): Notice | null {
  const notice = pendingNotice
  pendingNotice = null
  return notice
}

export function clearEngineeringNotice(): void {
  pendingNotice = null
}

/**
 * 统一更新入口：写入服务器 → 即时同步运行时行 → 按需重拉整树由服务器重建。
 * notice 由服务在 refresh 之前写入，确保重挂载后的页面一定能消费到。
 *
 * @param refresh 写回后是否触发整树刷新重挂载；位置更新仅改坐标、页面内即时同步，
 *   传 false 避免页面闪一下、组件状态丢失。
 */
export async function updateEngineering(
  row: ProjectTypeRow,
  patch: EngineeringPatch,
  notice?: string,
  refresh = true,
): Promise<ProjectTypeUpdatePayload> {
  if (!canEditEngineering()) throw new Error('请使用真实账号登录后更新工程信息')

  const payload = buildUpdatePayload(row, patch)
  if (!payload.name.trim()) throw new Error('工程名称不能为空')
  if (!payload.type.trim()) throw new Error('工程类型不能为空')
  if (payload.contractPrice != null && !Number.isFinite(payload.contractPrice)) {
    throw new Error('综合单价必须是数字')
  }

  await apiPost<void>('/api/projectType/update', payload)

  // 即时反馈：目录刷新是异步的，先把服务器将写入的值同步到运行时行（前端语义）
  row.name = payload.name
  row.type = payload.type
  row.standards = payload.standards || null
  row.quantity = payload.quantity || null
  row.contract_price = payload.contractPrice
  row.description = payload.description || null
  row.longitude = payload.dimension || null
  row.dimension = payload.longitude || null

  if (notice) pendingNotice = { text: notice, ok: true }
  if (refresh) requestCatalogRefresh()
  return payload
}

/** 详情字段编辑 */
export function updateEngineeringDetails(
  row: ProjectTypeRow,
  details: EngineeringDetailsPatch,
  notice?: string,
): Promise<ProjectTypeUpdatePayload> {
  return updateEngineering(row, details, notice)
}

/** 位置更新（坐标语义交换由 buildUpdatePayload 统一处理）；坐标即时同步到运行时行，不触发整页刷新 */
export function updateEngineeringPosition(
  row: ProjectTypeRow,
  position: GeoPosition | null,
  notice?: string,
): Promise<ProjectTypeUpdatePayload> {
  return updateEngineering(row, { position }, notice, false)
}
