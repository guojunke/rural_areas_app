import { DB_DATA, alive } from '../constant/rural_areas-data'

/** 工序进度取算术平均并四舍五入；无数据时为 0 */
export function averageProgress(values: (number | null | undefined)[]): number {
  const numbers = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  if (numbers.length === 0) return 0
  return Math.round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length)
}

/** 标段总进度：该标段下（可限定工程类型）所有工序 total_num 的平均值 */
export function tenderProgress(tenderId: number, type?: string): number {
  const engineeringIds = new Set(
    alive(DB_DATA.project_type)
      .filter((row) => row.tender_id === tenderId && (!type || row.type === type))
      .map((row) => row.id),
  )
  const values = DB_DATA.project_process
    .filter((row) => engineeringIds.has(row.pro_type_id))
    .map((row) => row.total_num)
  return averageProgress(values)
}
