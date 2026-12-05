import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import DetailTabs, { type DetailTab } from '../components/DetailTabs'
import EngineeringProgress from '../components/EngineeringProgress'
import ProgressFlow from '../components/ProgressFlow'
import QuickIcon from '../components/QuickIcon'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { MOCK_FLOW_STAGE_INDEX, engineeringTypeLabel } from '../constant/business'
import './ListPage.css'
import './EngineeringDetail.css'

type ResourceRow = {
  id: number
  title?: string | null
  file_name?: string | null
  type?: string | null
  remark?: string | null
  file_size?: number | null
  content_type?: string | null
}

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

  const resourceGroups = [
    { label: '关联资料', rows: documents as ResourceRow[] },
    { label: '现场影音', rows: videos as ResourceRow[] },
    { label: '工程图标', rows: attachments as ResourceRow[] },
  ]
  const resourceTotal = resourceGroups.reduce((sum, group) => sum + group.rows.length, 0)

  function renderRows(rows: ResourceRow[]) {
    if (rows.length === 0) return <EmptyState title="暂无数据" compact icon="notice" />
    return (
      <ul className="eng-resource-list">
        {rows.map((row) => {
          const rawTitle = row.title ?? row.file_name ?? '未命名'
          // hash 文件名截短，避免一长串字符破坏视觉
          const baseName = rawTitle.replace(/\.[^.]+$/, '')
          const title = /^[0-9a-f]{16,}$/i.test(baseName) ? `${baseName.slice(0, 8)}…${rawTitle.match(/\.[^.]+$/)?.[0] ?? ''}` : rawTitle
          const meta = row.file_size != null
            ? `${(row.file_size / 1024 / 1024).toFixed(2)} MB · ${row.content_type ?? '附件'}`
            : `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim()
          return (
            <li key={row.id} className="eng-resource-list__item">
              <span className="eng-resource-list__icon"><QuickIcon name="notice" /></span>
              <span className="eng-resource-list__text"><strong>{title}</strong><small>{meta}</small></span>
              <span className="eng-resource-list__arrow" aria-hidden="true">→</span>
            </li>
          )
        })}
      </ul>
    )
  }

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: '概览',
      content: (
        <div className="eng-overview">
          <div className="eng-overview__stats">
            <div><span>工程类型</span><strong>{engineeringTypeLabel(engineering.type)}</strong></div>
            <div><span>规格</span><strong>{engineering.standards ?? '—'}</strong></div>
            <div><span>数量</span><strong>{engineering.quantity ?? '—'}</strong></div>
            <div><span>综合单价</span><strong className="tabular">{engineering.contract_price != null ? `${engineering.contract_price.toFixed(2)} 元` : '—'}</strong></div>
          </div>
          <FieldGrid
            fields={[
              { label: '所属项目区', value: project?.project_name ?? '未关联' },
              { label: '所属标段', value: tender?.tender_name ?? '未关联' },
              { label: '坐标', value: engineering.longitude && engineering.dimension ? `${engineering.longitude}, ${engineering.dimension}` : null },
              { label: '创建时间', value: engineering.gmt_create },
              { label: '描述', value: engineering.description, wide: true },
            ]}
          />
        </div>
      ),
    },
    { id: 'progress', label: '施工进度', content: <EngineeringProgress engineeringId={engineering.id} /> },
    {
      id: 'flow',
      label: '审批流程',
      content: <ProgressFlow current={MOCK_FLOW_STAGE_INDEX} />,
    },
    {
      id: 'resources',
      label: '资料',
      badge: resourceTotal,
      content: (
        <div className="eng-resources">
          {resourceGroups.map((group) => (
            <section key={group.label}>
              <h3>{group.label}<span className="tabular">{group.rows.length}</span></h3>
              {renderRows(group.rows)}
            </section>
          ))}
        </div>
      ),
    },
  ]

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
      <DetailTabs tabs={tabs} storageKey={`detail-tab-engineering-${engineering.id}`} />
    </main>
  )
}
