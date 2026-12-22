import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import ProjectDescription from '../components/ProjectDescription'
import { DB_DATA, alive } from '../constant/rural_areas-data'
import './ListPage.css'

export default function ProjectDetail() {
  const { id } = useParams()
  const projectId = Number(id)
  const project = alive(DB_DATA.project).find((row) => row.id === projectId)

  if (!project) {
    return (
      <main className="shell list-page">
        <PageHeader title="项目不存在" crumbs={[{ label: '项目信息', to: '/projects' }, { label: '未找到' }]} />
        <EmptyState title="未找到该项目" description="可能已被删除或链接有误" icon="project" />
      </main>
    )
  }

  return (
    <main className="shell list-page">
      {project.title && (
        <article className="panel project-detail__desc">
          <ProjectDescription text={project.title} />
        </article>
      )}
    </main>
  )
}
