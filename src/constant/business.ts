/** 业务常量：工程类型中文映射、标段入口模式、流程阶段定义 */

/** 工程类型 code → 中文名（补齐后端 getAllProjectType 的 9 类，供进度聚合与兜底显示） */
export const ENGINEERING_TYPE_LABELS: Record<string, string> = {
  ROAD: '道路',
  BRIDGE: '桥梁',
  WELL: '机井',
  GREEN: '绿化',
  PIPE: '管网',
  DAM: '坝',
  POOL: '塘',
  ELEC: '电力',
  SMART: '智能',
  OTHER: '其他',
}

/** 工程类型 code → 图标（QuickIcon 已有 name） */
export const ENGINEERING_TYPE_ICONS: Record<string, string> = {
  ROAD: 'road',
  BRIDGE: 'bridge',
  WELL: 'well',
  GREEN: 'map',
  PIPE: 'section',
  DAM: 'dam',
  POOL: 'pool',
  ELEC: 'electric',
  SMART: 'smart',
  OTHER: 'project',
}

export function engineeringTypeLabel(code: string): string {
  return ENGINEERING_TYPE_LABELS[code] ?? '其他工程'
}

export function engineeringTypeIcon(code: string): string {
  return ENGINEERING_TYPE_ICONS[code] ?? 'project'
}

/**
 * 标段入口模式：
 * - overview：点击「标段情况」进入标段列表（当前使用）
 * - single：点击直接进入指定标段详情（待后端下发菜单类型后切换）
 */
export const SECTION_MODE: 'overview' | 'single' = 'overview'
export const SECTION_TARGET_TENDER_ID = 2

/** 详情页共用的审批流程阶段（所有工程对象一致） */
export const FLOW_STAGES = [
  '施工单位上传申报',
  '监理审核',
  '建设单位确认',
  '竣工验收',
  '资料归档',
] as const

/** mock 流程演示：当前处于第几个阶段（0-based，前 stageIndex 个已完成） */
export const MOCK_FLOW_STAGE_INDEX = 2

/** 上传资源根地址：VITE_UPLOAD_BASE_URL 未配置时返回空串（相对路径） */
export const UPLOAD_BASE_URL = (import.meta.env.VITE_UPLOAD_BASE_URL ?? '').replace(/\/$/, '')

/**
 * 已本地化的附件：构建时随前端发布，无需登录鉴权即可访问。
 * 远程 /file/ 接口要求登录态，裸 URL 会 401，因此这里优先返回本地副本。
 * 新增附件时：把文件放到 public/media/<stored_path> 并在此登记即可。
 */
const LOCAL_ASSETS = new Set([
  'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg',
  'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg',
  'video/2026-11/6637f4756765135943eb770b36e70a52_9371a83ad76344e3a4c4b96a89e4a979.jpeg',
])

/** 拼接附件可访问地址；data/blob 地址原样保留。
 *  若存的是旧域名 / 硬编码 IP 的绝对地址，只取其路径与查询，归一化到当前站点，避免引用失效旧地址。 */
export function assetUrl(storedPath: string): string {
  if (/^(data:|blob:)/i.test(storedPath)) return storedPath
  let path = storedPath
  const absolute = /^https?:\/\/[^/]+(\/.*)$/i.exec(storedPath)
  if (absolute) path = absolute[1]
  path = path.replace(/^\//, '')
  if (LOCAL_ASSETS.has(path)) return `${import.meta.env.BASE_URL}media/${path}`
  return `${UPLOAD_BASE_URL}/${path}`
}
