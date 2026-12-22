import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import ProjectDescription from '../components/ProjectDescription'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import './ListPage.css'

export default function Projects() {
  const projects = alive(DB_DATA.project)

  return (
    <main className="shell list-page">
      <PageHeader
        title="项目信息"
        eyebrow="常用服务"
        hideHeading={true}
        crumbs={[{ label: '项目信息' }]}
        description={`全县共 ${projects.length} 个项目区，点击查看详情及下属标段、工程量等信息`}
      />

      {projects.length === 0 ? (
        <EmptyState title="暂无项目区数据" description="数据同步后将在此展示" icon="project" />
      ) : (
        <ul className="list-page__cards">
          {projects.map((project) => (
            <li key={project.id}>
              <Link to={`/projects/${project.id}`} className="list-card panel" style={{ marginTop: '0.5rem' }}>
                <div className="list-card__body">
                  {project.title ? (
                    <ProjectDescription text={project.title} className="list-card__desc" />
                  ) : (
                    <span className="list-card__desc">暂无项目描述</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
