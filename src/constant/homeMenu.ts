/**
 * 首页「常用服务」按角色可见性配置。
 *
 * 角色字典取自线上 POST /api/user/getRole 实测（2026-12-06）：
 *   { 1: 超级管理员, 2: 业主, 3: 施工单位, 4: 监理 }
 * 登录接口 /api/user/login 同时返回 roleId 与 roleName，两者都可用于判定。
 *
 * 当前规则：业主、监理（以及超管）显示全部菜单；施工单位隐藏「监理日志」。
 * 后期调整菜单时只改这两张表，不需要动 Home.tsx；未配置的角色默认全部显示。
 */
import type { AuthUser } from '../services/session'

export type HomeMenuKey =
  | 'project'
  | 'section'
  | 'construction-log'
  | 'supervision-log'
  | 'approval'
  | 'notice'

/** 按 roleId 配置被隐藏的菜单；空数组表示全部显示 */
export const HOME_MENU_HIDDEN_BY_ROLE_ID: Record<number, HomeMenuKey[]> = {
  1: [], // 超级管理员
  2: [], // 业主
  3: ['supervision-log'], // 施工单位：不显示监理日志，其余都显示
  4: [], // 监理
}

/** roleId 缺失或后端角色字典变化时，按 roleName 兜底 */
export const HOME_MENU_HIDDEN_BY_ROLE_NAME: Record<string, HomeMenuKey[]> = {
  超级管理员: [],
  业主: [],
  施工单位: ['supervision-log'],
  监理: [],
}

/** 返回当前用户不可见的菜单 key 集合 */
export function hiddenHomeMenus(user: AuthUser | null): Set<HomeMenuKey> {
  if (!user) return new Set()
  const byId = typeof user.roleId === 'number' ? HOME_MENU_HIDDEN_BY_ROLE_ID[user.roleId] : undefined
  const byName = user.roleName ? HOME_MENU_HIDDEN_BY_ROLE_NAME[user.roleName] : undefined
  return new Set<HomeMenuKey>(byId ?? byName ?? [])
}

/** 按角色过滤常用服务入口 */
export function visibleHomeEntries<T extends { key: string }>(entries: T[], user: AuthUser | null): T[] {
  const hidden = hiddenHomeMenus(user)
  return entries.filter((entry) => !hidden.has(entry.key as HomeMenuKey))
}
