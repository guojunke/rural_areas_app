/**
 * 全站目录数据接入层。
 *
 * 字段契约来自线上 API 网关 http://8.153.180.201:8082 实测（2026-12-06），
 * 与本地 rural_areas 代码 / docs/api-contract.md 不是同一版本，务必以线上为准。
 * 这里把线上 camelCase 数据统一映射成前端 DB_DATA 的 snake_case 表结构，
 * 页面/组件/工具函数因此无需改动即可读取真实数据。
 *
 * 接口清单（本地 controller 已实现的只读部分）：
 * - GET /api/project/getBackendProjectIndex          项目区 → 标段 → 工程量整棵树。
 *       ★ 工程量节点自带 environmentImageList（现场照片）/ drawingImageList（设计图纸），
 *         线上实测（2026-12-06）共 5 张，均为文件名，可直接拼 /file/download?fileName=。
 *         本地 rural_areas 的 ProjectTypeVo 没有这两个字段，务必以线上为准。
 * - GET /api/progress/getTenderProgressList          按标段取工序进度
 * - GET /api/projectType/getPositionIconList         定位图标附件（roadIconList，与整树图片零交集）。
 *       ★ 写入独立的 project_type_position_icon 业务类型：它是地图定位图标，
 *         不是「工程图片」，不与整树 environment/drawing 图片混在同一视图。
 * - GET /api/notice/getAllNoticeType                通知单类型字典
 * - GET /api/notice/listNotice                      通知单列表（分页）
 * - GET /api/tenderData/listTenderData              标段资料列表（分页）
 * - GET /api/dailypaper/getDailyPaperList           日进度报告列表（分页）
 * - GET /api/video/listVideoData                    现场影音列表（分页）
 * - POST /api/user/getPages、/api/user/getRole      用户与角色字典
 * - GET /file/download?fileName=                    附件下载（免鉴权）
 *
 * 坐标语义：线上 dimension=经度、longitude=纬度（PC 原系统 AMap.LngLat(dimension, longitude)）；
 * 前端 DB_DATA 的历史语义是 longitude=经度、dimension=纬度（position.ts 据此解析），
 * 因此映射时做一次交换，保证首页缓存与详情静态解析两条链路一致。
 */
import type {
  DataTableMap, ProjectRow, TenderRow, ProjectProcessRow,
  NoticeTypeDictRow, FileAttachmentRow, SysRoleRow, SysUserRow,
} from '../constant/rural_areas-data'
import { apiGet, apiPost, apiFileUrl } from './apiClient'

type Page<T> = { dataList?: T[] | null; total?: number | null }

/* ---------------- 线上返回结构 ---------------- */

type ApiProjectType = {
  id: number
  name?: string | null
  type?: string | null
  typeName?: string | null
  standards?: string | null
  description?: string | null
  quantity?: string | null
  contractPrice?: number | null
  dimension?: string | number | null
  longitude?: string | number | null
  /** 现场照片文件名列表（线上版本新增，本地 ProjectTypeVo 无此字段） */
  environmentImageList?: string[] | null
  /** 设计图纸文件名列表（线上版本新增，本地 ProjectTypeVo 无此字段） */
  drawingImageList?: string[] | null
  /** 复验报告文件名列表（由 getTendersList 返回） */
  recheckReportList?: string[] | null
}

type ApiTenderMaterial = {
  id: number
  projectTypeList?: ApiProjectType[] | null
}

/** 工程量图片来源：现场照片 / 设计图纸 / 定位图标（与后端字段一一对应） */
export type EngineeringImageKind = 'environment' | 'drawing' | 'icon'

type ApiTender = {
  id: number
  tenderName?: string | null
  projectId?: number | null
  company?: string | null
  leader?: string | null
  phone?: string | null
  standards?: string | null
  title?: string | null
  category?: string | null
  creditCode?: string | null
  companyNature?: string | null
  registeredAddress?: string | null
  unitLeader?: string | null
  unitLeaderPhone?: string | null
  projectTypeList?: ApiProjectType[] | null
}

type ApiProject = {
  id: number
  projectName?: string | null
  standards?: string | null
  title?: string | null
  company?: string | null
  leader?: string | null
  phone?: string | null
  tenderList?: ApiTender[] | null
}

type ApiProgressStep = {
  key?: string | null
  label?: string | null
  dayNum?: number | string | null
  totalNum?: number | string | null
  unit?: string | null
}

type ApiProgressGroup = {
  name?: string | null
  type?: string | null
  projectTypes?: Array<{
    type?: string | null
    typeName?: string | null
    detailProcess?: {
      id?: number | null
      proTypeId?: number | null
      items?: ApiProgressStep[] | null
    } | null
  }> | null
}

type ApiIconProject = {
  id: number
  projectName?: string | null
  tendersVoList?: Array<{
    tenderId?: number | null
    tenderName?: string | null
    projectTypePositionList?: Array<{
      id: number
      roadIconList?: string[] | null
    }> | null
  }> | null
}

type ApiTenderData = {
  id: number
  gmtCreate?: string | null
  title?: string | null
  type?: string | null
  remark?: string | null
  projectName?: string | null
  tenderName?: string | null
  fileNameList?: string[] | null
}

type ApiNotice = {
  id: number
  num?: string | null
  type?: string | null
  content?: string | null
  proTypeName?: string | null
  projectName?: string | null
  tenderName?: string | null
  fileNameList?: string[] | null
}

type ApiDailyPaper = {
  id: number
  gmtCreate?: string | null
  content?: string | null
  projectName?: string | null
  tenderName?: string | null
}

type ApiVideo = {
  id: number
  gmtCreate?: string | null
  title?: string | null
  type?: string | null
  fileNameList?: string[] | null
}

type ApiUser = {
  id: number
  username?: string | null
  mobile?: string | null
  roleId?: number | null
  roleName?: string | null
  projectId?: number | null
  tenderId?: number | null
}

/* ---------------- 工具 ---------------- */

/** 分页载荷兼容：数组或 {dataList} 都接受 */
function rowsOf<T>(payload: T[] | Page<T> | null | undefined): T[] {
  if (Array.isArray(payload)) return payload
  return Array.isArray(payload?.dataList) ? payload.dataList : []
}

function text(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  return typeof value === 'string' ? value : String(value)
}

function numberOrNull(value: unknown): number | null {
  // Number(null) === 0，必须先排除空值，否则后端 null 会被显示成 0.00 元 / 0%
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

/** 附件可访问地址统一由 apiClient 提供，保证工程图片与其它模块口径一致 */
const attachmentUrl = apiFileUrl

function mimeOf(fileName: string): string {
  const ext = (fileName.match(/\.([a-z0-9]+)(?:[?#]|$)/i)?.[1] ?? '').toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
    return `image/${ext === 'jpg' ? 'jpeg' : ext}`
  }
  if (['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi', '3gp'].includes(ext)) {
    return `video/${ext === 'mov' ? 'quicktime' : ext}`
  }
  if (ext === 'pdf') return 'application/pdf'
  return 'application/octet-stream'
}

class AttachmentBuilder {
  private nextId = 1
  private readonly seen = new Set<string>()
  readonly rows: FileAttachmentRow[] = []

  add(
    businessType: string,
    businessId: number | null,
    fileName: string,
    gmtCreate = '',
    imageKind: EngineeringImageKind | null = null,
  ): void {
    if (!fileName || typeof fileName !== 'string') return
    // 同一业务对象下同名文件只保留一条：整树图片与定位图标接口可能重复返回
    const key = `${businessType}|${businessId ?? ''}|${fileName}`
    if (this.seen.has(key)) return
    this.seen.add(key)
    this.rows.push({
      id: this.nextId++,
      business_type: businessType,
      business_id: businessId,
      file_name: fileName,
      stored_path: attachmentUrl(fileName),
      file_size: null,
      content_type: mimeOf(fileName),
      gmt_create: gmtCreate,
      image_kind: imageKind,
    })
  }

  addAll(
    businessType: string,
    businessId: number | null,
    files: string[] | null | undefined,
    gmtCreate = '',
    imageKind: EngineeringImageKind | null = null,
  ): void {
    for (const file of Array.isArray(files) ? files : []) {
      this.add(businessType, businessId, file, gmtCreate, imageKind)
    }
  }
}

function emptyDB(): DataTableMap {
  return {
    project: [], tender: [], project_type: [], project_process: [],
    tender_data: [], daily_paper: [], notice: [], notice_type_dict: [],
    file_attachment: [], sys_role: [], sys_user: [],
  }
}

/** 单个接口失败只记录摘要并跳过，不影响其它模块 */
async function safe<T>(label: string, task: Promise<T>, errors: string[]): Promise<T | null> {
  try {
    return await task
  } catch {
    errors.push(label)
    return null
  }
}

/* ---------------- 主流程 ---------------- */

export type CatalogLoadResult = {
  db: DataTableMap
  /** 失败的接口标签；空数组表示全部成功 */
  errors: string[]
}

/**
 * 拉取并组装整个目录。项目区树是必需数据，失败时抛错由上层回落 mock；
 * 其余接口并行请求，单个失败只跳过对应表。
 */
export async function loadCatalog(): Promise<CatalogLoadResult> {
  const errors: string[] = []
  const db = emptyDB()
  const attachments = new AttachmentBuilder()

  const tree = await apiGet<ApiProject[]>('/api/project/getBackendProjectIndex')
  const projects = rowsOf(tree)
  const tenderMaterials = await safe<ApiTenderMaterial[]>(
    '工程量资料',
    apiGet<ApiTenderMaterial[]>('/api/tender/getTendersList'),
    errors,
  )
  const materialByProjectType = new Map<number, ApiProjectType>()
  for (const tender of rowsOf(tenderMaterials)) {
    for (const projectType of tender.projectTypeList ?? []) {
      materialByProjectType.set(projectType.id, projectType)
    }
  }

  for (const apiProject of projects) {
    const project: ProjectRow = {
      id: apiProject.id,
      project_name: text(apiProject.projectName) ?? '未命名项目区',
      standards: text(apiProject.standards),
      title: text(apiProject.title),
      company: text(apiProject.company),
      leader: text(apiProject.leader),
      phone: text(apiProject.phone),
      gmt_create: '', gmt_modified: '', is_deleted: 0,
    }
    db.project.push(project)

    for (const apiTender of apiProject.tenderList ?? []) {
      const tender: TenderRow = {
        id: apiTender.id,
        tender_name: text(apiTender.tenderName) ?? '未命名标段',
        project_id: apiTender.projectId ?? apiProject.id,
        company: text(apiTender.company),
        leader: text(apiTender.leader),
        phone: text(apiTender.phone),
        standards: text(apiTender.standards),
        title: text(apiTender.title),
        category: text(apiTender.category),
        credit_code: text(apiTender.creditCode),
        company_nature: text(apiTender.companyNature),
        registered_address: text(apiTender.registeredAddress),
        unit_leader: text(apiTender.unitLeader),
        unit_leader_phone: text(apiTender.unitLeaderPhone),
        gmt_create: '', gmt_modified: '', is_deleted: 0,
      }
      db.tender.push(tender)

      for (const apiType of apiTender.projectTypeList ?? []) {
        const material = materialByProjectType.get(apiType.id)
        db.project_type.push({
          id: apiType.id,
          project_id: tender.project_id,
          tender_id: tender.id,
          type: text(apiType.type) ?? 'OTHER',
          name: text(apiType.name) ?? '未命名工程',
          standards: text(apiType.standards),
          quantity: text(apiType.quantity),
          contract_price: numberOrNull(apiType.contractPrice),
          description: text(apiType.description),
          // 线上 dimension=经度 / longitude=纬度 → 交换到前端语义
          longitude: text(apiType.dimension),
          dimension: text(apiType.longitude),
          road_icon: null, green_icon: null,
          gmt_create: '', gmt_modified: '', is_deleted: 0,
        })

        // 整棵树按「项目 → 标段 → 工程量」层级携带图片文件名，绑定到该工程量 id。
        // 只登记文件名与来源分类，URL 统一由 /file/download 免鉴权拼装，不做任何本机缓存。
        // 复验报告在整树接口与 getTendersList 两处都可能返回；合并去重，避免某一侧空数组
        // （后端默认空 List，不是 null）把另一侧真实存在的报告覆盖掉。
        const environmentImages = [
          ...new Set([
            ...(apiType.environmentImageList ?? []),
            ...(material?.environmentImageList ?? []),
          ]),
        ]
        const drawingImages = [
          ...new Set([
            ...(apiType.drawingImageList ?? []),
            ...(material?.drawingImageList ?? []),
          ]),
        ]
        const recheckFiles = [
          ...new Set([
            ...(apiType.recheckReportList ?? []),
            ...(material?.recheckReportList ?? []),
          ]),
        ]
        attachments.addAll('project_type_icon', apiType.id, environmentImages, '', 'environment')
        attachments.addAll('project_type_icon', apiType.id, drawingImages, '', 'drawing')
        attachments.addAll('project_type_recheck_report', apiType.id, recheckFiles)
      }
    }
  }

  /** 名称 → id，用于补齐只带名称的列表接口（资料/通知/日报） */
  const projectIdByName = new Map(db.project.map((row) => [row.project_name, row.id]))
  const tenderIdByName = new Map(db.tender.map((row) => [row.tender_name, row.id]))
  const resolveProject = (name: unknown): number | null => projectIdByName.get(text(name) ?? '') ?? null
  const resolveTender = (name: unknown): number | null => tenderIdByName.get(text(name) ?? '') ?? null

  // 进度按标段并行；其余辅助接口一并并发，缩短首屏等待
  const [progressResults, icons, tenderData, notices, noticeTypes, dailyPapers, videos, users, roles] = await Promise.all([
    Promise.all(db.tender.map((tender) => safe(
      `进度·${tender.tender_name}`,
      apiGet<ApiProgressGroup[]>('/api/progress/getTenderProgressList', {
        projectId: tender.project_id, tenderId: tender.id,
      }),
      errors,
    ))),
    safe<ApiIconProject[]>('定位图标', apiGet<ApiIconProject[]>('/api/projectType/getPositionIconList'), errors),
    safe<Page<ApiTenderData>>('标段资料', apiGet<Page<ApiTenderData>>('/api/tenderData/listTenderData', { pageNum: 1, pageSize: 100 }), errors),
    safe<Page<ApiNotice>>('通知单', apiGet<Page<ApiNotice>>('/api/notice/listNotice', { pageNum: 1, pageSize: 100 }), errors),
    safe<string[]>('通知单类型', apiGet<string[]>('/api/notice/getAllNoticeType'), errors),
    safe<Page<ApiDailyPaper>>('日报', apiGet<Page<ApiDailyPaper>>('/api/dailypaper/getDailyPaperList', { pageNum: 1, pageSize: 100 }), errors),
    safe<Page<ApiVideo>>('现场影音', apiGet<Page<ApiVideo>>('/api/video/listVideoData', { pageNum: 1, pageSize: 100 }), errors),
    safe<Page<ApiUser>>('用户列表', apiPost<Page<ApiUser>>('/api/user/getPages', { pageNum: 1, pageSize: 100 }), errors),
    safe<Record<string, string>>('角色字典', apiPost<Record<string, string>>('/api/user/getRole', {}), errors),
  ])

  /* 工序进度 → project_process（id 稳定，仅用于前端列表 key；更新走 /api/progress/update） */
  for (const groups of progressResults) {
    for (const group of rowsOf(groups)) {
      for (const item of group.projectTypes ?? []) {
        const detail = item.detailProcess
        const proTypeId = Number(detail?.proTypeId)
        if (!Number.isFinite(proTypeId) || proTypeId <= 0) continue
        const items = detail?.items ?? []
        items.forEach((step, index) => {
          const key = text(step.key)
          if (!key) return
          const row: ProjectProcessRow = {
            id: proTypeId * 1000 + index + 1,
            pro_type_id: proTypeId,
            item_key: key,
            day_num: numberOrNull(step.dayNum) ?? 0,
            total_num: numberOrNull(step.totalNum) ?? 0,
            unit: text(step.unit) ?? '%',
            label: text(step.label) ?? undefined,
            sort_order: index,
            gmt_create: '', gmt_modified: '',
          }
          db.project_process.push(row)
        })
      }
    }
  }

  /* 定位图标 → 独立业务类型。实测与整树 environment/drawing 零交集，属于地图定位标记，
     不是「工程图片」；隔离后工程图片视图严格只来自 getBackendProjectIndex 整棵树。 */
  for (const iconProject of rowsOf(icons)) {
    for (const iconTender of iconProject.tendersVoList ?? []) {
      for (const position of iconTender.projectTypePositionList ?? []) {
        attachments.addAll('project_type_position_icon', position.id, position.roadIconList, '', 'icon')
      }
    }
  }

  /* 标段资料 */
  for (const row of rowsOf(tenderData)) {
    const gmt = text(row.gmtCreate) ?? ''
    db.tender_data.push({
      id: row.id,
      project_id: resolveProject(row.projectName),
      tender_id: resolveTender(row.tenderName),
      title: text(row.title) ?? '未命名资料',
      type: text(row.type),
      remark: text(row.remark),
      gmt_create: gmt, gmt_modified: gmt, is_deleted: 0,
    })
    attachments.addAll('tender_data', row.id, row.fileNameList, gmt)
  }

  /* 通知单 */
  for (const row of rowsOf(notices)) {
    db.notice.push({
      id: row.id,
      num: text(row.num),
      project_id: resolveProject(row.projectName),
      tender_id: resolveTender(row.tenderName),
      pro_type_id: null,
      pro_type_name: text(row.proTypeName),
      type: text(row.type),
      content: text(row.content),
      gmt_create: '', gmt_modified: '', is_deleted: 0,
    })
    attachments.addAll('notice', row.id, row.fileNameList)
  }

  /* 通知单类型字典 */
  const typeNames = Array.isArray(noticeTypes) ? noticeTypes : []
  typeNames.forEach((name, index) => {
    const row: NoticeTypeDictRow = { id: index + 1, name: String(name), gmt_create: '' }
    db.notice_type_dict.push(row)
  })

  /* 日报 */
  for (const row of rowsOf(dailyPapers)) {
    const gmt = text(row.gmtCreate) ?? ''
    db.daily_paper.push({
      id: row.id,
      project_id: resolveProject(row.projectName),
      tender_id: resolveTender(row.tenderName),
      content: text(row.content),
      paper_date: gmt.slice(0, 10),
      gmt_create: gmt, gmt_modified: gmt, is_deleted: 0,
    })
  }

  /* 现场影音附件（供媒体检索；首页轮播由 homeApi 单独按「是否app显示」过滤） */
  for (const row of rowsOf(videos)) {
    const gmt = text(row.gmtCreate) ?? ''
    attachments.addAll('video', row.id, row.fileNameList, gmt)
  }

  /* 用户与角色 */
  for (const row of rowsOf(users)) {
    const user: SysUserRow = {
      id: row.id,
      username: text(row.username) ?? '',
      mobile: text(row.mobile) ?? '',
      password: '',
      role_id: numberOrNull(row.roleId) ?? 0,
      project_id: numberOrNull(row.projectId),
      tender_id: numberOrNull(row.tenderId),
      status: 1, gmt_create: '', gmt_modified: '', is_deleted: 0,
    }
    db.sys_user.push(user)
  }
  if (roles && typeof roles === 'object') {
    for (const [key, value] of Object.entries(roles)) {
      const id = Number(key)
      if (!Number.isFinite(id)) continue
      const row: SysRoleRow = {
        id, role_name: String(value), remark: null, gmt_create: '', gmt_modified: '',
      }
      db.sys_role.push(row)
    }
  }

  db.file_attachment = attachments.rows
  return { db, errors }
}
