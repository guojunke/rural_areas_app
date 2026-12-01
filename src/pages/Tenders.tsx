import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import './ListPage.css'

export default function Tenders() {
  const tenders = alive(DB_DATA.tender)
  const projectName = (projectId: number) => alive(DB_DATA.project).find((row) => row.id === projectId)?.project_name ?? '未关联项目区'

  return (
    <main className="shell list-page">
      <PageHeader
        title="标段总览"
        eyebrow="常用服务"
        crumbs={[{ label: '标段情况' }]}
        description={`全县共 ${tenders.length} 个标段，点击查看标段详情及工程量、资料等信息`}
      />

      {tenders.length === 0 ? (
        <EmptyState title="暂无标段数据" description="数据同步后将在此展示" icon="section" />
      ) : (
        <ul className="list-page__cards">
          {tenders.map((tender) => {
            const engineeringCount = alive(DB_DATA.project_type).filter((row) => row.tender_id === tender.id).length
            return (
              <li key={tender.id}>
                <Link to={`/tenders/${tender.id}`} className="list-card panel">
                  <span className="list-card__icon"><QuickIcon name="section" /></span>
                  <span className="list-card__body">
                    <span className="list-card__title">{tender.tender_name}</span>
                    <span className="list-card__desc">{projectName(tender.project_id)}</span>
                    <span className="list-card__tags">
                      <span>{engineeringCount} 项工程</span>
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
