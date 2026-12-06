/**
 * 工程进度编辑数据层：编辑结果写回共享的 DB_DATA.project_process，并做本机持久化。
 * 首页整体进度、标段列表、工程量列表与工程详情共用同一份数据，保存后自动同步。
 *
 * 权限：当前全部角色可编辑；接入角色数据后只需替换 canEditProgress()。
 */
import { DB_DATA, type ProjectProcessRow } from '../constant/rural_areas-data'

type ProgressOverride = {
  total_num: number
  day_num: number
  gmt_modified: string
}

export type ProgressUpdate = {
  id: number
  total: number
  day: number
}

const STORAGE_KEY = 'biyang.project.progress.v1'

/** 后续接入角色数据后在这里按角色判断；当前全部显示 */
export function canEditProgress(): boolean { return true }

function readOverrides(): Record<string, ProgressOverride> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, ProgressOverride> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue
      const candidate = value as Partial<ProgressOverride>
      const total = Number(candidate.total_num)
      const day = Number(candidate.day_num)
      if (!Number.isFinite(total) || !Number.isFinite(day)) continue
      result[key] = {
        total_num: Math.max(0, Math.min(100, total)),
        day_num: Math.max(0, Math.min(100, day)),
        gmt_modified: typeof candidate.gmt_modified === 'string' ? candidate.gmt_modified : '',
      }
    }
    return result
  } catch {
    return {}
  }
}

function writeOverrides(overrides: Record<string, ProgressOverride>): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides))
    return true
  } catch {
    return false
  }
}

function applyOverride(row: ProjectProcessRow, override: ProgressOverride): void {
  row.total_num = override.total_num
  row.day_num = override.day_num
  if (override.gmt_modified) row.gmt_modified = override.gmt_modified
}

let hydrated = false

/** 应用入口调用一次：把本机编辑记录覆盖到共享数据，刷新后各页面口径一致 */
export function hydrateProgressOverrides(): void {
  if (hydrated) return
  hydrated = true
  const overrides = readOverrides()
  for (const row of DB_DATA.project_process) {
    const override = overrides[String(row.id)]
    if (override) applyOverride(row, override)
  }
}

/** 校验输入：0-100 的整数，空值或非数字返回错误提示 */
export function validateProgressValue(raw: string, label: string): { ok: boolean; value: number; error: string } {
  const trimmed = raw.trim()
  if (!/^\d{1,3}$/.test(trimmed)) return { ok: false, value: 0, error: `${label}需填写 0-100 的整数` }
  const value = Number(trimmed)
  if (value < 0 || value > 100) return { ok: false, value, error: `${label}需在 0-100 之间` }
  return { ok: true, value, error: '' }
}

/**
 * 保存进度：同步内存数据与本机记录。接口就绪后替换本函数的持久化实现即可，
 * 上层编辑界面与进度展示逻辑无需改动。
 */
export function saveProgressValues(updates: ProgressUpdate[]): { saved: boolean; modifiedAt: string; persisted: boolean } {
  const overrides = readOverrides()
  const modifiedAt = new Date().toISOString().replace('T', ' ').slice(0, 19)
  let changed = false

  for (const update of updates) {
    const row = DB_DATA.project_process.find((item) => item.id === update.id)
    if (!row) continue
    const override: ProgressOverride = {
      total_num: Math.max(0, Math.min(100, Math.round(update.total))),
      day_num: Math.max(0, Math.min(100, Math.round(update.day))),
      gmt_modified: modifiedAt,
    }
    applyOverride(row, override)
    overrides[String(update.id)] = override
    changed = true
  }

  return { saved: changed, modifiedAt, persisted: changed && writeOverrides(overrides) }
}
