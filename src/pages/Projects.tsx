import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import './ListPage.css'

export default function Projects() {
  const projects = alive(DB_DATA.project)

  return (
    <main className="shell list-page">
      <PageHeader
        title="项目信息"
        eyebrow="常用服务"
        crumbs={[{ label: '项目信息' }]}
        description={`全县共 ${projects.length} 个项目区，点击查看详情及下属标段、工程量等信息`}
      />

      {projects.length === 0 ? (
        <EmptyState title="暂无项目区数据" description="数据同步后将在此展示" icon="project" />
      ) : (
        <ul className="list-page__cards">
          {projects.map((project) => {
            const tenderCount = byField(DB_DATA.tender, 'project_id', project.id).filter((row) => row.is_deleted !== 1).length
            const engineeringCount = byField(DB_DATA.project_type, 'project_id', project.id).filter((row) => row.is_deleted !== 1).length
            return (
              <li key={project.id}>
                <Link to={`/projects/${project.id}`} className="list-card panel">
                  <span className="list-card__icon"><QuickIcon name="project" /></span>
                  <span className="list-card__body">
                    <span className="list-card__title">{project.project_name}</span>
                    <span className="list-card__desc">{project.title || project.standards || '暂无项目描述'}</span>
                    <span className="list-card__tags">
                      <span>{tenderCount} 个标段</span>
                      <span>{engineeringCount} 项工程</span>
                      {project.company && <span>{project.company}</span>}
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
