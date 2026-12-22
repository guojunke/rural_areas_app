/**
 * rural_areas 数据库静态数据映射（自动生成）
 * 来源：ECS 8.153.180.201 · MySQL 5.7.44 · 数据库 rural_areas
 * 导出时间：2026-12-01 21:00 (GMT+8)
 *
 * 说明：
 * - 字段命名与数据库保持一致（snake_case），NULL 用 null 表示
 * - 共 12 张表、107 个字段、38 行数据
 * - 枚举与中文字段映射放在文件末尾，画页面可直接复用
 * - 业务数据请过滤 is_deleted === 0（联调残留数据为 1）
 *
 * 运行时：DB_DATA 为代理，真实登录后由 services/catalogApi.ts 注入线上数据，
 * 未登录 / 演示登录 / 接口失败时回落到本文件的静态数据。
 */
import { getCatalogDB, initCatalogStore } from '../services/catalogStore'

// ============================================================
// 一、字段类型定义
// ============================================================

/** 项目区 */
export interface ProjectRow {
  id: number;
  project_name: string;
  standards: string | null;
  title: string | null;
  company: string | null;
  leader: string | null;
  phone: string | null;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 标段 */
export interface TenderRow {
  id: number;
  tender_name: string;
  project_id: number;
  company: string | null;
  leader: string | null;
  phone: string | null;
  standards: string | null;
  title: string | null;
  /** 标段类别 */
  category?: string | null;
  /** 统一社会信用代码 */
  credit_code?: string | null;
  /** 单位性质 */
  company_nature?: string | null;
  /** 单位注册地址 */
  registered_address?: string | null;
  /** 单位负责人 */
  unit_leader?: string | null;
  /** 单位负责人联系方式 */
  unit_leader_phone?: string | null;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 工程量（地图打点） */
export interface ProjectTypeRow {
  id: number;
  project_id: number;
  tender_id: number;
  type: string;
  name: string;
  standards: string | null;
  quantity: string | null;
  contract_price: number | null;
  description: string | null;
  dimension: string | null;
  longitude: string | null;
  road_icon: string | null;
  green_icon: string | null;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 工程进度明细 */
export interface ProjectProcessRow {
  id: number;
  pro_type_id: number;
  item_key: string;
  day_num: number | null;
  total_num: number | null;
  unit: string | null;
  /** 后端下发的工序中文名；静态演示数据没有此字段，用 PROGRESS_ITEM_LABELS 兜底 */
  label?: string;
  /** 后端工序顺序，保证 9 类工程的展示顺序与服务端一致 */
  sort_order?: number;
  gmt_create: string;
  gmt_modified: string;
}

/** 标段资料 */
export interface TenderDataRow {
  id: number;
  project_id: number | null;
  tender_id: number | null;
  title: string;
  type: string | null;
  remark: string | null;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 日进度报告 */
export interface DailyPaperRow {
  id: number;
  project_id: number | null;
  tender_id: number | null;
  content: string | null;
  paper_date: string;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 通知单 */
export interface NoticeRow {
  id: number;
  num: string | null;
  project_id: number | null;
  tender_id: number | null;
  pro_type_id: number | null;
  pro_type_name: string | null;
  type: string | null;
  content: string | null;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

/** 通知单类型字典 */
export interface NoticeTypeDictRow {
  id: number;
  name: string;
  gmt_create: string;
}

/** 上传附件 */
export interface FileAttachmentRow {
  id: number;
  business_type: string;
  business_id: number | null;
  file_name: string;
  stored_path: string;
  file_size: number | null;
  content_type: string | null;
  gmt_create: string;
  /** 工程量图片来源分类（仅 project_type_icon 有值）：现场照片 / 设计图纸 / 定位图标 */
  image_kind?: 'environment' | 'drawing' | 'icon' | null;
}

/** 角色 */
export interface SysRoleRow {
  id: number;
  role_name: string;
  remark: string | null;
  gmt_create: string;
  gmt_modified: string;
}

/** 后台用户 */
export interface SysUserRow {
  id: number;
  username: string;
  mobile: string;
  password: string;
  role_id: number;
  project_id: number | null;
  tender_id: number | null;
  status: number;
  gmt_create: string;
  gmt_modified: string;
  is_deleted: number;
}

// ============================================================
// 二、表数据
// ============================================================

export const projectRows: ProjectRow[] = [
  {
    id: 1,
    project_name: '接口联调项目-1795532235750已更新',
    standards: null,
    title: null,
    company: null,
    leader: null,
    phone: null,
    gmt_create: '2026-11-24 22:57:16',
    gmt_modified: '2026-11-24 22:57:24',
    is_deleted: 1,
  },
  {
    id: 2,
    project_name: '系统默认归属',
    standards: null,
    title: null,
    company: null,
    leader: null,
    phone: null,
    gmt_create: '2026-11-30 09:24:04',
    gmt_modified: '2026-11-30 09:24:04',
    is_deleted: 0,
  },
];

export const tenderRows: TenderRow[] = [
  {
    id: 1,
    tender_name: '联调标段-1795532235750',
    project_id: 1,
    company: '联调单位2',
    leader: '测试',
    phone: '13800000000',
    standards: null,
    title: null,
    gmt_create: '2026-11-24 22:57:17',
    gmt_modified: '2026-11-24 22:57:24',
    is_deleted: 1,
  },
  {
    id: 2,
    tender_name: '标段一',
    project_id: 2,
    company: '标段一',
    leader: '标段一',
    phone: '16666666666',
    standards: null,
    title: null,
    category: '施工',
    credit_code: '91411726MA3X8P7K2B',
    company_nature: '有限责任公司',
    registered_address: '河南省驻马店市泌阳县产业集聚区兴业路 8 号',
    unit_leader: '王建国',
    unit_leader_phone: '0396-7888888',
    gmt_create: '2026-11-30 09:24:04',
    gmt_modified: '2026-11-30 09:24:04',
    is_deleted: 0,
  },
];

export const projectTypeRows: ProjectTypeRow[] = [
  {
    id: 1,
    project_id: 1,
    tender_id: 1,
    type: 'WELL',
    name: '联调机井-1795532235750',
    standards: '50米',
    quantity: '1眼',
    contract_price: 1200,
    description: '已更新',
    dimension: null,
    longitude: null,
    road_icon: null,
    green_icon: null,
    gmt_create: '2026-11-24 22:57:18',
    gmt_modified: '2026-11-24 22:57:23',
    is_deleted: 1,
  },
  {
    id: 2,
    project_id: 2,
    tender_id: 2,
    type: 'WELL',
    name: '井1',
    standards: null,
    quantity: null,
    contract_price: 1200,
    description: null,
    dimension: null,
    longitude: null,
    road_icon: null,
    green_icon: null,
    gmt_create: '2026-11-30 09:24:25',
    gmt_modified: '2026-11-30 09:24:25',
    is_deleted: 0,
  },
  {
    id: 3,
    project_id: 2,
    tender_id: 2,
    type: 'ROAD',
    name: '路1',
    standards: '15',
    quantity: '2',
    contract_price: 2000,
    description: null,
    dimension: null,
    longitude: null,
    road_icon: null,
    green_icon: null,
    gmt_create: '2026-11-30 09:25:18',
    gmt_modified: '2026-11-30 09:25:18',
    is_deleted: 0,
  },
];

export const projectProcessRows: ProjectProcessRow[] = [
  { id: 2, pro_type_id: 3, item_key: 'brace', day_num: 70, total_num: 100, unit: '%', gmt_create: '2026-11-30 14:34:19', gmt_modified: '2026-11-30 14:36:57' },
  { id: 3, pro_type_id: 3, item_key: 'packing', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:19', gmt_modified: '2026-11-30 14:34:19' },
  { id: 4, pro_type_id: 3, item_key: 'roadbed', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:19', gmt_modified: '2026-11-30 14:34:19' },
  { id: 5, pro_type_id: 3, item_key: 'end', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:19', gmt_modified: '2026-11-30 14:34:19' },
  { id: 6, pro_type_id: 2, item_key: 'borehole', day_num: 50, total_num: 100, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:36:51' },
  { id: 7, pro_type_id: 2, item_key: 'tubing', day_num: 0, total_num: 20, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:36:51' },
  { id: 8, pro_type_id: 2, item_key: 'wellbay', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:34:28' },
  { id: 9, pro_type_id: 2, item_key: 'pump', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:34:28' },
  { id: 10, pro_type_id: 2, item_key: 'ditch', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:34:28' },
  { id: 11, pro_type_id: 2, item_key: 'dischargingTube', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:34:28' },
  { id: 12, pro_type_id: 2, item_key: 'watergap', day_num: 0, total_num: 0, unit: '%', gmt_create: '2026-11-30 14:34:28', gmt_modified: '2026-11-30 14:34:28' },
];

export const tenderDataRows: TenderDataRow[] = [
  // {
  //   id: 1,
  //   project_id: 1,
  //   tender_id: 1,
  //   title: '联调资料-1795532235750',
  //   type: '开工资料',
  //   remark: '联调',
  //   gmt_create: '2026-11-24 22:57:20',
  //   gmt_modified: '2026-11-24 22:57:23',
  //   is_deleted: 1,
  // },
  // {
  //   id: 2,
  //   project_id: 2,
  //   tender_id: 2,
  //   title: '路一',
  //   type: '开工资料',
  //   remark: '111',
  //   gmt_create: '2026-11-30 19:36:27',
  //   gmt_modified: '2026-11-30 19:36:27',
  //   is_deleted: 0,
  // },
];

export const dailyPaperRows: DailyPaperRow[] = [];

export const noticeRows: NoticeRow[] = [];

export const noticeTypeDictRows: NoticeTypeDictRow[] = [
  { id: 1, name: '开工通知', gmt_create: '2026-11-24 22:39:38' },
  { id: 2, name: '整改通知', gmt_create: '2026-11-24 22:39:38' },
  { id: 3, name: '停工通知', gmt_create: '2026-11-24 22:39:38' },
  { id: 4, name: '复工通知', gmt_create: '2026-11-24 22:39:38' },
  { id: 5, name: '验收通知', gmt_create: '2026-11-24 22:39:38' },
];

export const fileAttachmentRows: FileAttachmentRow[] = [
  {
    id: 4,
    business_type: 'project_type_icon',
    business_id: 2,
    file_name: 'f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg',
    stored_path: 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_de607b3c8f1e41ce93c1ad43ef9d670b.jpg',
    file_size: 1231816,
    content_type: 'image/jpeg',
    gmt_create: '2026-11-30 19:29:28',
  },
  {
    id: 5,
    business_type: 'project_type_icon',
    business_id: 3,
    file_name: 'f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg',
    stored_path: 'project_type_icon/2026-11/f26a0d886fbd66a25ed248cb8baf707b_72f4a318689e47a9af816e98116c844c.jpg',
    file_size: 1231816,
    content_type: 'image/jpeg',
    gmt_create: '2026-11-30 19:29:46',
  },
  {
    id: 6,
    business_type: 'tender_data',
    business_id: 2,
    file_name: 'goods_wisdom_pad-master_99158958ae0b484f9346ae14b7a4313f.zip',
    stored_path: 'tender_data/2026-11/goods_wisdom_pad-master_99158958ae0b484f9346ae14b7a4313f.zip',
    file_size: 3882041,
    content_type: 'application/zip',
    gmt_create: '2026-11-30 19:36:27',
  },
];

export const sysRoleRows: SysRoleRow[] = [
  {
    id: 1,
    role_name: '超级管理员',
    remark: '不绑定项目区，可见全部数据',
    gmt_create: '2026-11-24 22:39:38',
    gmt_modified: '2026-11-24 22:39:38',
  },
  {
    id: 2,
    role_name: '项目管理员',
    remark: '绑定项目区，管理该项目区下标段与工程',
    gmt_create: '2026-11-24 22:39:38',
    gmt_modified: '2026-11-24 22:39:38',
  },
  {
    id: 3,
    role_name: '现场人员',
    remark: '绑定标段，负责进度与资料填报',
    gmt_create: '2026-11-24 22:39:38',
    gmt_modified: '2026-11-24 22:39:38',
  },
];

/** 后台用户（password 为 BCrypt 密文，仅供测试数据还原，勿在页面回显） */
export const sysUserRows: SysUserRow[] = [
  {
    id: 1,
    username: '测试账号',
    mobile: '15617755653',
    password: '$2a$10$H6MmrTdyUoUd/1F8jgCGh.eMpyRZmdDDvXdd6H8P6ZNIRfatvkaQy',
    role_id: 1,
    project_id: null,
    tender_id: null,
    status: 1,
    gmt_create: '2026-11-24 22:39:38',
    gmt_modified: '2026-11-28 18:09:04',
    is_deleted: 0,
  },
  {
    id: 2,
    username: '联调用户已更新',
    mobile: '19932235750',
    password: '$2a$10$IVltSXwEifX4V7hcIC5wnesLJ.DZiVAYhDTRZ5ZY.cKQuaEvB1RRS',
    role_id: 2,
    project_id: 1,
    tender_id: 1,
    status: 1,
    gmt_create: '2026-11-24 22:57:21',
    gmt_modified: '2026-11-24 22:57:23',
    is_deleted: 1,
  },
  {
    id: 3,
    username: '标段一',
    mobile: '16666666666',
    password: '$2a$10$QAe30hQ/WhGf8/AiZTpCCOzVdbwYWveSZKqKIw/5xqmM.eN0quV72',
    role_id: 2,
    project_id: 2,
    tender_id: 2,
    status: 1,
    gmt_create: '2026-11-30 09:27:54',
    gmt_modified: '2026-11-30 09:27:54',
    is_deleted: 0,
  },
  {
    id: 4,
    username: '施工1',
    mobile: '15555555555',
    password: '$2a$10$YPVrwsioo/p7O9Fs2w2WNuAYublLuZg9KSOhN1BRnY/786XClNuVq',
    role_id: 3,
    project_id: 2,
    tender_id: 2,
    status: 1,
    gmt_create: '2026-11-30 09:29:16',
    gmt_modified: '2026-11-30 09:29:16',
    is_deleted: 0,
  },
];

// ============================================================
// 三、总映射（按表名索引）
// ============================================================

/** DB_DATA 的表结构；运行时数据表与静态演示数据都遵循此形状 */
export type DataTableMap = {
  project: ProjectRow[];
  tender: TenderRow[];
  project_type: ProjectTypeRow[];
  project_process: ProjectProcessRow[];
  tender_data: TenderDataRow[];
  daily_paper: DailyPaperRow[];
  notice: NoticeRow[];
  notice_type_dict: NoticeTypeDictRow[];
  file_attachment: FileAttachmentRow[];
  sys_role: SysRoleRow[];
  sys_user: SysUserRow[];
};

const STATIC_DB: DataTableMap = {
  project: projectRows,
  tender: tenderRows,
  project_type: projectTypeRows,
  project_process: projectProcessRows,
  tender_data: tenderDataRows,
  daily_paper: dailyPaperRows,
  notice: noticeRows,
  notice_type_dict: noticeTypeDictRows,
  file_attachment: fileAttachmentRows,
  sys_role: sysRoleRows,
  sys_user: sysUserRows,
};

// 静态数据登记为回落副本；之后的真实数据由 CatalogProvider 注入运行时容器。
initCatalogStore(STATIC_DB)

/**
 * 全站数据表入口。用代理指向 catalogStore 的当前数据：真实登录并成功加载后，
 * 所有页面、组件与工具函数（progressOf / tenderProgress / searchAll / media.ts …）
 * 无需改动即可读到线上数据；未登录、演示登录或接口失败时自动回落到 STATIC_DB。
 */
export const DB_DATA: DataTableMap = new Proxy({} as DataTableMap, {
  get(_target, key: string | symbol) {
    return getCatalogDB()[key as TableName]
  },
});

export type TableName = keyof DataTableMap;

/** 表名 → 中文名 */
export const TABLE_LABELS: Record<TableName, string> = {
  project: '项目区',
  tender: '标段',
  project_type: '工程量',
  project_process: '工程进度明细',
  tender_data: '标段资料',
  daily_paper: '日进度报告',
  notice: '通知单',
  notice_type_dict: '通知单类型字典',
  file_attachment: '上传附件',
  sys_role: '角色',
  sys_user: '后台用户',
};

/** 字段名 → 中文标签（画表格表头 / 表单 label 直接用） */
export const FIELD_LABELS: Record<TableName, Record<string, string>> = {
  project: {
    id: 'ID', project_name: '项目名称', standards: '规格', title: '描述',
    company: '中标公司', leader: '负责人', phone: '负责人电话',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  tender: {
    id: 'ID', tender_name: '标段名称', project_id: '所属项目区', company: '中标单位',
    leader: '负责人', phone: '负责人电话', standards: '规格', title: '描述',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  project_type: {
    id: 'ID', project_id: '项目区', tender_id: '标段', type: '工程类型', name: '工程名称',
    standards: '规格/宽度', quantity: '数量/长度', contract_price: '综合单价（元）',
    description: '描述', dimension: '纬度', longitude: '经度',
    road_icon: '道路图标', green_icon: '绿化图标',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  project_process: {
    id: 'ID', pro_type_id: '工程量ID', item_key: '进度项', day_num: '昨日进度',
    total_num: '累计进度', unit: '单位', gmt_create: '创建时间', gmt_modified: '更新时间',
  },
  tender_data: {
    id: 'ID', project_id: '项目区', tender_id: '标段', title: '标题', type: '资料类型',
    remark: '备注', gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  daily_paper: {
    id: 'ID', project_id: '项目区', tender_id: '标段', content: '日报内容', paper_date: '报告日期',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  notice: {
    id: 'ID', num: '通知单编号', project_id: '项目区', tender_id: '标段',
    pro_type_id: '工程量ID', pro_type_name: '关联工程名称', type: '通知类型', content: '描述',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
  notice_type_dict: { id: 'ID', name: '类型名称', gmt_create: '创建时间' },
  file_attachment: {
    id: 'ID', business_type: '业务类型', business_id: '业务记录ID', file_name: '文件名',
    stored_path: '存储路径', file_size: '文件大小', content_type: 'MIME类型', gmt_create: '上传时间',
  },
  sys_role: {
    id: 'ID', role_name: '角色名称', remark: '备注', gmt_create: '创建时间', gmt_modified: '更新时间',
  },
  sys_user: {
    id: 'ID', username: '姓名', mobile: '登录账号（手机号）', password: '密码（BCrypt密文）',
    role_id: '角色', project_id: '绑定项目区', tender_id: '绑定标段', status: '状态',
    gmt_create: '创建时间', gmt_modified: '更新时间', is_deleted: '已删除',
  },
};

// ============================================================
// 四、枚举常量
// ============================================================

export const IS_DELETED = { NORMAL: 0, DELETED: 1 } as const;
export const USER_STATUS = { ENABLED: 1, DISABLED: 0 } as const;
export const ROLE_ID = { SUPER_ADMIN: 1, PROJECT_ADMIN: 2, FIELD_STAFF: 3 } as const;
export const PROJECT_TYPE_CODE = { WELL: 'WELL', ROAD: 'ROAD' } as const;

/** 进度项 key → 中文名 */
export const PROGRESS_ITEM_LABELS: Record<string, string> = {
  borehole: '钻孔', tubing: '下管', wellbay: '井台', pump: '水泵',
  ditch: '沟渠', dischargingTube: '排水管', watergap: '出水口',
  brace: '支撑', packing: '铺设', roadbed: '路床', end: '完工',
};

/** 按工程类型分组的进度项顺序（画进度条按此顺序） */
export const PROGRESS_ITEMS_BY_TYPE: Record<string, string[]> = {
  WELL: ['borehole', 'tubing', 'wellbay', 'pump', 'ditch', 'dischargingTube', 'watergap'],
  ROAD: ['brace', 'packing', 'roadbed', 'end'],
};

/** 通知类型（等价于 notice_type_dict 表数据） */
export const NOTICE_TYPES = ['开工通知', '整改通知', '停工通知', '复工通知', '验收通知'] as const;
/** 标段资料类型 */
export const TENDER_DATA_TYPES = ['开工资料', '过程资料', '竣工资料', '付款资料', '验收资料'] as const;
/** 附件业务类型（已出现值） */
export const BUSINESS_TYPES = ['project_type_icon', 'tender_data', 'notice', 'daily_paper'] as const;

// ============================================================
// 五、常用查询辅助
// ============================================================

/** 过滤掉软删除记录 */
export function alive<T extends object>(rows: T[]): T[] {
  return rows.filter((row) => (row as { is_deleted?: number }).is_deleted !== 1);
}

/** 按外键取子表记录 */
export function byField<T>(rows: T[], field: keyof T, value: T[keyof T]): T[] {
  return rows.filter((row) => row[field] === value);
}

/** 取某工程量的进度项（后端有 sort_order 时用后端顺序，演示数据用静态定义顺序） */
export function progressOf(proTypeId: number): (ProjectProcessRow & { label: string })[] {
  const items = byField(DB_DATA.project_process, 'pro_type_id', proTypeId);
  const parent = DB_DATA.project_type.find((row) => row.id === proTypeId);
  const order = parent ? (PROGRESS_ITEMS_BY_TYPE[parent.type] ?? []) : [];
  const runtimeOrder = items.every((item) => typeof item.sort_order === 'number');
  return [...items]
    .sort((a, b) => {
      if (runtimeOrder && a.sort_order != null && b.sort_order != null) {
        return a.sort_order - b.sort_order;
      }
      const ia = order.indexOf(a.item_key);
      const ib = order.indexOf(b.item_key);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    })
    .map((item) => ({ ...item, label: item.label ?? PROGRESS_ITEM_LABELS[item.item_key] ?? item.item_key }));
}
