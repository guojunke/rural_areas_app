import { Link, useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive, progressOf } from '../constant/rural_areas-data'
import { engineeringTypeIcon, engineeringTypeLabel } from '../constant/business'
import { averageProgress } from '../services/progress'
import { engineeringDetailPath, tenderListPath } from '../router/paths'
import './ListPage.css'

/** 标段下工程列表：承接「整体进度 → 工程类型标段 → 标段」的下钻，type 决定展示道路/桥梁等类型 */
export default function TenderEngineering() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const tenderId = Number(id)
  const type = params.get('type') ?? ''
  const typeLabel = type ? engineeringTypeLabel(type) : ''
  const tender = alive(DB_DATA.tender).find((row) => row.id === tenderId)

  if (!tender) {
    return (
      <main className="shell list-page">
        <PageHeader title="标段不存在" crumbs={[{ label: '标段情况', to: tenderListPath() }, { label: '未找到' }]} />
        <EmptyState title="未找到该标段" description="可能已被删除或链接有误" icon="section" />
      </main>
    )
  }

  const rows = alive(DB_DATA.project_type)
    .filter((row) => row.tender_id === tender.id && (!type || row.type === type))
  const projectName = alive(DB_DATA.project).find((row) => row.id === tender.project_id)?.project_name ?? '未关联项目区'
  const listLabel = type ? `${typeLabel}工程列表` : '工程列表'

  return (
    <main className="shell list-page">
      <PageHeader
        title={`${tender.tender_name} · ${listLabel}`}
        eyebrow={type ? '整体进度' : '标段情况'}
        crumbs={[
          { label: '标段情况', to: tenderListPath() },
          ...(type ? [{ label: `${typeLabel}工程标段`, to: tenderListPath(type) }] : []),
          { label: tender.tender_name, to: `/tenders/${tender.id}` },
          { label: listLabel },
        ]}
        description={`共 ${rows.length} 项${typeLabel}工程，点击查看施工进度与详情`}
      />

      <div className="list-page__tools">
        <span>{projectName}</span>
        <Link to={`/tenders/${tender.id}`}>查看标段详情 →</Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={type ? `该标段暂无${typeLabel}工程` : '该标段暂无工程'}
          description="切换其他工程类型或等待数据同步"
          icon={type ? engineeringTypeIcon(type) : 'road'}
        />
      ) : (
        <ul className="list-page__cards">
          {rows.map((row) => {
            const progress = averageProgress(progressOf(row.id).map((step) => step.total_num))
            return (
              <li key={row.id}>
                <Link
                  to={engineeringDetailPath(row.id, tender.id, type || undefined)}
                  className="list-card panel eng-card"
                >
                  <span className="list-card__icon"><QuickIcon name={engineeringTypeIcon(row.type)} /></span>
                  <span className="list-card__body">
                    <span className="eng-card__top">
                      <span className="list-card__title">{row.name}</span>
                      <span className="eng-card__price tabular">
                        {row.contract_price != null ? `${row.contract_price.toFixed(2)} 元` : ''}
                      </span>
                    </span>
                    <span className="list-card__desc">
                      {engineeringTypeLabel(row.type)} · {row.standards ?? '规格未填'}{row.quantity ? ` · ${row.quantity}` : ''}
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
