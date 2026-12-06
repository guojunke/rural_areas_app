import { Link, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { ENGINEERING_TYPE_LABELS, engineeringTypeIcon, engineeringTypeLabel } from '../constant/business'
import { tenderProgress } from '../services/progress'
import { tenderEngineeringPath } from '../router/paths'
import './ListPage.css'

export default function Tenders() {
  const [params] = useSearchParams()
  const type = params.get('type') ?? ''
  const typeLabel = type ? (ENGINEERING_TYPE_LABELS[type] ?? engineeringTypeLabel(type)) : ''

  const allTenders = alive(DB_DATA.tender)
  const engineering = alive(DB_DATA.project_type)
  const tenders = type
    ? allTenders.filter((tender) => engineering.some((row) => row.tender_id === tender.id && row.type === type))
    : allTenders

  const projectName = (projectId: number) => alive(DB_DATA.project).find((row) => row.id === projectId)?.project_name ?? '未关联项目区'

  return (
    <main className="shell list-page">
      <PageHeader
        title={type ? `${typeLabel}工程标段进度` : '标段总览'}
        eyebrow={type ? '整体进度' : '常用服务'}
        crumbs={type
          ? [{ label: '标段情况', to: '/tenders' }, { label: `${typeLabel}工程标段` }]
          : [{ label: '标段情况' }]}
        description={type
          ? `共 ${tenders.length} 个标段涉及${typeLabel}工程，进度为该标段下该类型所有工序的平均值`
          : `全县共 ${tenders.length} 个标段，点击查看该标段下所有工程`}
      />

      {tenders.length === 0 ? (
        <EmptyState
          title={type ? '该类型暂无标段' : '暂无标段数据'}
          description={type ? '切换其他类型或等待数据同步' : '数据同步后将在此展示'}
          icon={type ? engineeringTypeIcon(type) : 'section'}
        />
      ) : (
        <ul className="list-page__cards">
          {tenders.map((tender) => {
            const matched = engineering.filter((row) => row.tender_id === tender.id && (!type || row.type === type))
            const progress = tenderProgress(tender.id, type || undefined)
            return (
              <li key={tender.id}>
                <Link to={tenderEngineeringPath(tender.id, type || undefined)} className="list-card panel">
                  <span className="list-card__icon">
                    <QuickIcon name={type ? engineeringTypeIcon(type) : 'section'} />
                  </span>
                  <span className="list-card__body">
                    <span className="list-card__title">
                      {tender.tender_name}{type ? ` · ${typeLabel}工程` : ''}
                    </span>
                    <span className="list-card__desc">
                      {projectName(tender.project_id)} · {type ? `${typeLabel}工程总进度` : '全部工程总进度'}
                    </span>
                    <span className="eng-card__progress">
                      <span className="eng-card__track">
                        <span className="eng-card__fill" style={{ width: `${progress}%` }} />
                      </span>
                      <span className="eng-card__value tabular">{progress}%</span>
                    </span>
                    <span className="list-card__tags">
                      <span>{matched.length} 项工程</span>
                      {tender.company && <span>{tender.company}</span>}
                      {tender.leader && <span>{tender.leader}</span>}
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
