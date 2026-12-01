import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import SubContentList, { type SubItem } from '../components/SubContentList'
import EngineeringProgress from '../components/EngineeringProgress'
import ProgressFlow from '../components/ProgressFlow'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { MOCK_FLOW_STAGE_INDEX, engineeringTypeLabel } from '../constant/business'
import './ListPage.css'
import './EngineeringDetail.css'

export default function EngineeringDetail() {
  const { id } = useParams()
  const engineeringId = Number(id)
  const engineering = alive(DB_DATA.project_type).find((row) => row.id === engineeringId)

  if (!engineering) {
    return (
      <main className="shell list-page">
        <PageHeader title="工程不存在" crumbs={[{ label: '工程量', to: '/engineering' }, { label: '未找到' }]} />
        <EmptyState title="未找到该工程量" description="可能已被删除或链接有误" icon="road" />
      </main>
    )
  }

  const project = alive(DB_DATA.project).find((row) => row.id === engineering.project_id)
  const tender = alive(DB_DATA.tender).find((row) => row.id === engineering.tender_id)
  const documents = byField(DB_DATA.tender_data, 'tender_id', engineering.tender_id).filter((row) => row.is_deleted !== 1)
  const videos = alive(DB_DATA.video)
  const attachments = byField(DB_DATA.file_attachment, 'business_id', engineering.id)
    .filter((row) => row.business_type === 'project_type_icon')

  const documentItems: SubItem[] = documents.map((row) => ({
    key: `doc-${row.id}`,
    title: row.title,
    subtitle: `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim(),
    icon: 'notice',
  }))
  const videoItems: SubItem[] = videos.map((row) => ({
    key: `video-${row.id}`,
    title: row.title,
    subtitle: `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim(),
    icon: 'map',
  }))
  const attachmentItems: SubItem[] = attachments.map((row) => ({
    key: `file-${row.id}`,
    title: row.file_name,
    subtitle: row.file_size != null
      ? `${(row.file_size / 1024 / 1024).toFixed(2)} MB · ${row.content_type ?? '附件'}`
      : (row.content_type ?? '附件'),
    icon: 'notice',
  }))

  return (
    <main className="shell list-page">
      <PageHeader
        title={engineering.name}
        eyebrow="工程详情"
        crumbs={[
          { label: '工程量', to: '/engineering' },
          ...(project ? [{ label: project.project_name, to: `/projects/${project.id}` }] : []),
          ...(tender ? [{ label: tender.tender_name, to: `/tenders/${tender.id}` }] : []),
          { label: engineering.name },
        ]}
        description={`${engineeringTypeLabel(engineering.type)} · ${engineering.standards ?? '规格未填'}`}
      />

      <FieldGrid
        fields={[
          { label: '工程名称', value: engineering.name },
          { label: '工程类型', value: engineeringTypeLabel(engineering.type) },
          { label: '所属项目区', value: project?.project_name ?? '未关联' },
          { label: '所属标段', value: tender?.tender_name ?? '未关联' },
          { label: '规格 / 宽度', value: engineering.standards },
          { label: '数量 / 长度', value: engineering.quantity },
          {
            label: '综合单价',
            value: engineering.contract_price != null ? `${engineering.contract_price.toFixed(2)} 元` : null,
          },
          { label: '坐标', value: engineering.longitude && engineering.dimension ? `${engineering.longitude}, ${engineering.dimension}` : null },
          { label: '描述', value: engineering.description, wide: true },
        ]}
      />

      <section className="engineering-detail__panel panel">
        <h2 className="engineering-detail__heading">施工进度</h2>
        <EngineeringProgress engineeringId={engineering.id} />
      </section>

      <section className="engineering-detail__panel panel">
        <h2 className="engineering-detail__heading">审批流程</h2>
        <ProgressFlow current={MOCK_FLOW_STAGE_INDEX} />
        <p className="engineering-detail__note">流程节点为示例数据，接口接入后替换为真实流转状态。</p>
      </section>

      <SubContentList title="关联资料" items={documentItems} emptyText="暂无关联资料" />
      <SubContentList title="现场影音" items={videoItems} emptyText="暂无现场影音" />
      <SubContentList title="工程图标" items={attachmentItems} emptyText="暂无图标附件" />
    </main>
  )
}
