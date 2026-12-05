import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive, progressOf } from '../constant/rural_areas-data'
import { ENGINEERING_TYPE_LABELS, engineeringTypeIcon, engineeringTypeLabel } from '../constant/business'
import './ListPage.css'

export default function Engineering() {
  const [params] = useSearchParams()
  const typeParam = params.get('type') ?? ''
  const [activeType, setActiveType] = useState(typeParam)
  const all = alive(DB_DATA.project_type)
  const types = Array.from(new Set(all.map((row) => row.type)))
  const rows = activeType ? all.filter((row) => row.type === activeType) : all

  const tenderName = (id: number) => alive(DB_DATA.tender).find((row) => row.id === id)?.tender_name ?? '未关联标段'

  return (
    <main className="shell list-page">
      <PageHeader
        title="工程量列表"
        eyebrow="工程对象"
        crumbs={[{ label: '工程量' }]}
        description={`共 ${all.length} 项工程，点击进入详情查看工序进度与审批流程`}
      />

      <div className="list-page__filter" role="group" aria-label="按工程类型筛选">
        <button type="button" className={activeType === '' ? 'is-active' : ''} onClick={() => setActiveType('')}>
          全部
        </button>
        {types.map((type) => (
          <button
            type="button"
            key={type}
            className={activeType === type ? 'is-active' : ''}
            onClick={() => setActiveType(type)}
          >
            {ENGINEERING_TYPE_LABELS[type] ?? engineeringTypeLabel(type)}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="该类型暂无工程量" description="切换其他类型或等待数据同步" icon="road" />
      ) : (
        <ul className="list-page__cards">
          {rows.map((row) => {
            const steps = progressOf(row.id)
            const progress = steps.length
              ? Math.round(steps.reduce((sum, item) => sum + (item.total_num ?? 0), 0) / steps.length)
              : 0
            return (
              <li key={row.id}>
                <Link to={`/engineering/${row.id}`} className="list-card panel eng-card">
                  <span className="list-card__icon"><QuickIcon name={engineeringTypeIcon(row.type)} /></span>
                  <span className="list-card__body">
                    <span className="eng-card__top">
                      <span className="list-card__title">{row.name}</span>
                      <span className="eng-card__price tabular">{row.contract_price != null ? `${row.contract_price.toFixed(2)} 元` : ''}</span>
                    </span>
                    <span className="list-card__desc">
                      {engineeringTypeLabel(row.type)} · {tenderName(row.tender_id)} · {row.standards ?? '规格未填'}
                    </span>
                    <span className="eng-card__progress">
                      <span className="eng-card__track"><span className="eng-card__fill" style={{ width: `${progress}%` }} /></span>
                      <span className="eng-card__value tabular">{progress}%</span>
                    </span>
                  </span>
                  <span className="list-card__arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
