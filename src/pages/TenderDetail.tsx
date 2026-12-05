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

export default function TenderDetail() {
  const { id } = useParams()
  const tenderId = Number(id)
  const tender = alive(DB_DATA.tender).find((row) => row.id === tenderId)

  if (!tender) {
    return (
      <main className="shell list-page">
        <PageHeader title="标段不存在" crumbs={[{ label: '标段情况', to: '/tenders' }, { label: '未找到' }]} />
        <EmptyState title="未找到该标段" description="可能已被删除或链接有误" icon="section" />
      </main>
    )
  }

  const project = alive(DB_DATA.project).find((row) => row.id === tender.project_id)
  const engineerings = byField(DB_DATA.project_type, 'tender_id', tender.id).filter((row) => row.is_deleted !== 1)
  const tenderData = byField(DB_DATA.tender_data, 'tender_id', tender.id).filter((row) => row.is_deleted !== 1)
  const videos = alive(DB_DATA.video)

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
    icon: 'notice',
  }))
  const videoItems: SubItem[] = videos.map((row) => ({
    key: `video-${row.id}`,
    title: row.title,
    subtitle: `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim(),
    icon: 'map',
  }))

  const relatedTotal = engineeringItems.length + documentItems.length + videoItems.length

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: '概览',
      content: (
        <FieldGrid
          fields={[
            { label: '标段名称', value: tender.tender_name },
            { label: '所属项目区', value: project?.project_name ?? '未关联' },
            { label: '中标单位', value: tender.company },
            { label: '负责人', value: tender.leader },
            { label: '负责人电话', value: tender.phone },
            { label: '规格', value: tender.standards },
            { label: '描述', value: tender.title, wide: true },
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
          <SubContentList title="工程量" items={engineeringItems} emptyText="该标段暂无工程量" />
          <SubContentList title="标段资料" items={documentItems} emptyText="暂无标段资料" />
          <SubContentList title="现场影音" items={videoItems} emptyText="暂无现场影音" />
        </div>
      ),
    },
  ]

  return (
    <main className="shell list-page">
      <PageHeader
        title={tender.tender_name}
        eyebrow="标段情况"
        crumbs={[
          { label: '标段情况', to: '/tenders' },
          { label: project?.project_name ?? '未关联项目区', to: project ? `/projects/${project.id}` : undefined },
          { label: tender.tender_name },
        ]}
      />
      <DetailTabs tabs={tabs} storageKey={`detail-tab-tender-${tender.id}`} />
    </main>
  )
}
