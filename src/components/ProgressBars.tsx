import { Link } from 'react-router-dom'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { ENGINEERING_TYPE_LABELS, engineeringTypeLabel } from '../constant/business'
import { averageProgress } from '../services/progress'
import type { TypeProgress } from '../services/homeApi'
import './ProgressBars.css'

type ProgressBarsProps = {
  /**
   * 后端汇总后的整体进度（不区分标段）。传入空数组表示接口成功但暂无进度数据；
   * 不传 / null 表示接口未取到，此时回落到本机演示数据。
   */
  rows?: TypeProgress[] | null
}

/**
 * 本机演示口径：跨所有项目、标段，按工程类型聚合。
 * 计算规则：该类型下所有工程量、所有工序的 total_num 取算术平均，保留整数。
 */
function aggregateByType(): TypeProgress[] {
  const types = alive(DB_DATA.project_type)
  const processes = DB_DATA.project_process
  const groups = new Map<string, number[]>()

  for (const engineering of types) {
    const items = processes.filter((row) => row.pro_type_id === engineering.id && row.total_num != null)
    if (items.length === 0) continue
    const bucket = groups.get(engineering.type) ?? []
    bucket.push(...items.map((row) => row.total_num as number))
    groups.set(engineering.type, bucket)
  }

  return Array.from(groups.entries())
    .map(([code, values]) => ({
      code,
      label: ENGINEERING_TYPE_LABELS[code] ?? engineeringTypeLabel(code),
      progress: averageProgress(values),
      count: values.length,
      engineeringCount: types.filter((item) => item.type === code).length,
    }))
    .sort((a, b) => b.progress - a.progress)
}

export default function ProgressBars({ rows }: ProgressBarsProps) {
  const data = rows ?? aggregateByType()

  if (data.length === 0) {
    return <p className="progress-empty">暂无进度数据</p>
  }

  return (
    <ul className="progress-list">
      {data.filter((row) => row.progress > 0).map((row) => (
        <li className="progress-item" key={row.code}>
          <Link to={`/tenders?type=${encodeURIComponent(row.code)}`} className="progress-item__link">
            <div className="progress-item__head">
              <span className="progress-item__name">{row.label}工程</span>
              <span className="progress-item__value tabular">{row.progress}%</span>
            </div>
            <div
              className="progress-item__track"
              role="progressbar"
              aria-label={`${row.label}工程整体进度`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={row.progress}
            >
              <span className="progress-item__fill" style={{ width: `${row.progress}%` }} />
            </div>
            <div className="progress-item__meta">
              <span>{row.count} 个工序节点</span>
              <span>共 {row.engineeringCount} 项工程</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
