import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import DetailTabs, { type DetailTab } from '../components/DetailTabs'
import SubContentList from '../components/SubContentList'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import type { SubItem } from '../components/SubContentList'
import './ListPage.css'
import './EngineeringDetail.css'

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

  const tenders = byField(DB_DATA.tender, 'project_id', project.id).filter((row) => row.is_deleted !== 1)
  const engineerings = byField(DB_DATA.project_type, 'project_id', project.id).filter((row) => row.is_deleted !== 1)
  const tenderData = byField(DB_DATA.tender_data, 'project_id', project.id).filter((row) => row.is_deleted !== 1)
  const videos = alive(DB_DATA.video)

  const tenderItems: SubItem[] = tenders.map((row) => ({
    key: `tender-${row.id}`,
    title: row.tender_name,
    subtitle: `${row.company ?? '未填中标单位'} · ${row.leader ?? '负责人未填'}`,
    to: `/tenders/${row.id}`,
    icon: 'section',
  }))
  const engineeringItems: SubItem[] = engineerings.map((row) => ({
    key: `engineering-${row.id}`,
    title: row.name,
    subtitle: `${engineeringTypeLabel(row.type)} · ${row.standards ?? '规格未填'}`,
    meta: row.contract_price != null ? `${row.contract_price.toFixed(2)} 元` : undefined,
    to: `/engineering/${row.id}`,
    icon: 'road',
  }))
  const documentItems: SubItem[] = tenderData.map((row) => ({
    key: `tender-data-${row.id}`,
    title: row.title,
    subtitle: `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim(),
    to: `/tenders/${row.tender_id ?? ''}`,
    icon: 'notice',
  }))
  const videoItems: SubItem[] = videos.map((row) => ({
    key: `video-${row.id}`,
    title: row.title,
    subtitle: `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim(),
    icon: 'map',
  }))

  const relatedTotal = tenderItems.length + engineeringItems.length + documentItems.length + videoItems.length

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: '概览',
      content: (
        <FieldGrid
          fields={[
            { label: '项目名称', value: project.project_name },
            { label: '规格', value: project.standards },
            { label: '中标公司', value: project.company },
            { label: '负责人', value: project.leader },
            { label: '负责人电话', value: project.phone },
            { label: '创建时间', value: project.gmt_create },
            { label: '项目描述', value: project.title, wide: true },
          ]}
        />
      ),
    },
    {
      id: 'related',
      label: '关联内容',
      badge: relatedTotal,
      content: (
        <div className="detail-tab-stack">
          <SubContentList title="下属标段" items={tenderItems} emptyText="该项目暂无标段" />
          <SubContentList title="工程量" items={engineeringItems} emptyText="该项目暂无工程量" />
          <SubContentList title="标段资料" items={documentItems} emptyText="暂无标段资料" />
          <SubContentList title="现场影音" items={videoItems} emptyText="暂无现场影音" />
        </div>
      ),
    },
  ]

  return (
    <main className="shell list-page">
      <PageHeader
        title={project.project_name}
        eyebrow="项目信息"
        crumbs={[{ label: '项目信息', to: '/projects' }, { label: project.project_name }]}
        description={project.title ?? undefined}
      />
      <DetailTabs tabs={tabs} storageKey={`detail-tab-project-${project.id}`} />
    </main>
  )
}
