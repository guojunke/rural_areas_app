import { useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid, { type Field } from '../components/FieldGrid'
import CollapsiblePanel from '../components/CollapsiblePanel'
import SubContentList from '../components/SubContentList'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { engineeringTypeLabel } from '../constant/business'
import { engineeringDetailPath } from '../router/paths'
import type { SubItem } from '../components/SubContentList'
import './ListPage.css'
import './EngineeringDetail.css'
import './TenderDetail.css'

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

  const engineerings = byField(DB_DATA.project_type, 'tender_id', tender.id).filter((row) => row.is_deleted !== 1)

  const engineeringItems: SubItem[] = engineerings.map((row) => ({
    key: `engineering-${row.id}`,
    title: row.name,
    subtitle: `${engineeringTypeLabel(row.type)} · ${row.standards ?? '规格未填'}`,
    meta: row.contract_price != null ? `${row.contract_price.toFixed(2)} 元` : undefined,
    to: engineeringDetailPath(row.id, tender.id),
    icon: 'road',
  }))

  // 字段与后端 tender 表（schema.sql）一一对应：标段编号及名称、中标单位、单位负责人、项目经理/总监及其联系方式
  const detailFields: Field[] = [
    { label: '标段编号及名称', value: tender.tender_name, wide: true },
    { label: '中标（成交）单位', value: tender.company },
    { label: '单位负责人', value: tender.unit_leader },
    { label: '负责人电话', value: tender.unit_leader_phone },
    { label: '项目经理／总监理工程师', value: tender.leader },
    { label: '联系方式', value: tender.phone },
  ]

  return (
    <main className="shell list-page">
      <PageHeader
        title={tender.tender_name}
        eyebrow="标段情况"
        crumbs={[
          { label: '标段情况', to: '/tenders' },
          { label: tender.tender_name },
        ]}
      />
      <CollapsiblePanel
        title="标段详情"
        summary={tender.company ? `中标单位：${tender.company}` : '信息未填报'}
        className="tender-detail__overview"
      >
        <FieldGrid fields={detailFields} />
      </CollapsiblePanel>
      <div className="detail-tab-stack">
        <SubContentList title="工程量" items={engineeringItems} emptyText="该标段暂无工程量" />
      </div>
    </main>
  )
}
