/**
 * 首页「常用服务」按角色可见性配置。
 *
 * 角色字典取自线上 POST /api/user/getRole 实测（2026-12-06）：
 *   { 1: 超级管理员, 2: 业主, 3: 施工单位, 4: 监理 }
 * 登录接口 /api/user/login 同时返回 roleId 与 roleName，两者都可用于判定。
 *
 * 当前规则：业主、监理显示三项业务菜单；施工单位仅显示施工日志和通知单；
 * 超级管理员及未知角色不显示业务菜单。
 */
import type { AuthUser } from '../services/session'

export type HomeMenuKey =
  | 'project'
  | 'section'
  | 'construction-log'
  | 'supervision-log'
  | 'approval'
  | 'notice'
  | 'fund-payment'
  | 'milestone'

/**
 * 按 roleId 配置被隐藏的菜单；空数组表示全部显示。
 * 资金拨付、里程碑仅业主（roleId=2）可见，其余角色（含超级管理员、施工单位、监理）全部隐藏。
 */
export const HOME_MENU_HIDDEN_BY_ROLE_ID: Record<number, HomeMenuKey[]> = {
  1: ['construction-log', 'supervision-log', 'notice', 'fund-payment', 'milestone'], // 超级管理员
  2: [], // 业主：唯一可见资金拨付与里程碑的角色
  3: ['supervision-log', 'fund-payment', 'milestone'], // 施工单位：不显示监理日志、资金拨付与里程碑
  4: ['fund-payment', 'milestone'], // 监理
}

/** roleId 缺失或后端角色字典变化时，按 roleName 兜底 */
export const HOME_MENU_HIDDEN_BY_ROLE_NAME: Record<string, HomeMenuKey[]> = {
  超级管理员: ['construction-log', 'supervision-log', 'notice', 'fund-payment', 'milestone'],
  业主: [],
  施工单位: ['supervision-log', 'fund-payment', 'milestone'],
  监理: ['fund-payment', 'milestone'],
}

/** 返回当前用户不可见的菜单 key 集合 */
export function hiddenHomeMenus(user: AuthUser | null): Set<HomeMenuKey> {
  const businessMenus: HomeMenuKey[] = ['construction-log', 'supervision-log', 'notice', 'fund-payment', 'milestone']
  if (!user) return new Set(businessMenus)
  const byId = typeof user.roleId === 'number' ? HOME_MENU_HIDDEN_BY_ROLE_ID[user.roleId] : undefined
  const byName = user.roleName ? HOME_MENU_HIDDEN_BY_ROLE_NAME[user.roleName] : undefined
  return new Set<HomeMenuKey>(byId ?? byName ?? businessMenus)
}

/** 按角色过滤常用服务入口 */
export function visibleHomeEntries<T extends { key: string }>(entries: T[], user: AuthUser | null): T[] {
  const hidden = hiddenHomeMenus(user)
  return entries.filter((entry) => !hidden.has(entry.key as HomeMenuKey))
}
