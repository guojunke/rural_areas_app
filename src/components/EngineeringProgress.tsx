import { progressOf } from '../constant/rural_areas-data'
import EmptyState from './EmptyState'
import './EngineeringProgress.css'

/** 工序进度条：按工程类型定义的工序顺序展示累计进度与昨日增量 */
export default function EngineeringProgress({ engineeringId }: { engineeringId: number }) {
  const items = progressOf(engineeringId)
  const average = items.length
    ? Math.round(items.reduce((sum, item) => sum + (item.total_num ?? 0), 0) / items.length)
    : 0

  if (items.length === 0) {
    return <EmptyState title="暂无工序进度数据" description="施工进度更新后将在此展示" icon="road" compact />
  }

  return (
    <div className="engineering-progress">
      <div className="engineering-progress__summary">
        <span>工序平均完成度</span>
        <strong className="tabular">{average}%</strong>
      </div>
      <ul className="engineering-progress__list">
        {items.map((item) => {
          const value = Math.max(0, Math.min(100, item.total_num ?? 0))
          return (
            <li className="engineering-progress__item" key={item.id}>
              <div className="engineering-progress__head">
                <span className="engineering-progress__label">{item.label}</span>
                <span className="engineering-progress__values tabular">
                  <span className="engineering-progress__day">昨日 +{item.day_num ?? 0}{item.unit ?? ''}</span>
                  <strong>{value}{item.unit ?? '%'}</strong>
                </span>
              </div>
              <div
                className="engineering-progress__track"
                role="progressbar"
                aria-label={`${item.label}进度`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={value}
              >
                <span className="engineering-progress__fill" style={{ width: `${value}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
