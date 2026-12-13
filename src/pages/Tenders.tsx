import { Link, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import SubContentList, { type SubItem } from '../components/SubContentList'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import { ENGINEERING_TYPE_LABELS, engineeringTypeIcon, engineeringTypeLabel } from '../constant/business'
import { tenderProgress } from '../services/progress'
import { engineeringDetailPath, tenderEngineeringPath } from '../router/paths'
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
  const engineeringItems: SubItem[] = engineering
    .filter((row) => !type || row.type === type)
    .map((row) => ({
      key: `engineering-${row.id}`,
      title: row.name,
      subtitle: `${engineeringTypeLabel(row.type)} · ${row.standards ?? '规格未填'}`,
      meta: row.contract_price != null ? `${row.contract_price.toFixed(2)} 元` : undefined,
      to: engineeringDetailPath(row.id, row.tender_id, type || undefined),
      icon: 'road',
    }))

  return (
    <main className="shell list-page">
      <PageHeader
        hideHeading={true}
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
        <ul className="list-page__cards" style={{ marginTop: '0.5rem' }}>
          {tenders.map((tender) => {
            const matched = engineering.filter((row) => row.tender_id === tender.id && (!type || row.type === type))
            const progress = tenderProgress(tender.id, type || undefined)
            return (
              <li key={tender.id}>
                <Link
                  to={type ? tenderEngineeringPath(tender.id, type) : `/tenders/${tender.id}`}
                  className="list-card panel"
                >
                  <span className="list-card__icon">
                    <QuickIcon name={type ? engineeringTypeIcon(type) : 'section'} />
                  </span>
                  <span className="list-card__body">
                    <span className="list-card__title">
                      {tender.tender_name}{type ? ` · ${typeLabel}工程` : ''}
                    </span>
                    {/* <span className="list-card__desc">
                      {projectName(tender.project_id)} · {type ? `${typeLabel}工程总进度` : '全部工程总进度'}
                    </span> */}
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
      <SubContentList
        title="工程量汇总"
        items={engineeringItems}
        emptyText={type ? `暂无${typeLabel}工程量` : '暂无工程量'}
      />
    </main>
  )
}
