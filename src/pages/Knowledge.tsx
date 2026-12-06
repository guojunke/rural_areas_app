import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import QuickIcon from '../components/QuickIcon'
import { policyDocuments, standardDocuments } from '../constant/mockDocuments'
import './Knowledge.css'

const sections = [
  {
    key: 'policy',
    label: '政策文件',
    icon: 'policy',
    to: '/policies',
    description: '国家、省、县各级政策与实施意见',
    count: policyDocuments.length,
  },
  {
    key: 'standard',
    label: '规范文件',
    icon: 'standard',
    to: '/standards',
    description: '农田建设、施工与验收技术规范',
    count: standardDocuments.length,
  },
]

export default function Knowledge() {
  return (
    <main className="shell knowledge-page">
      <PageHeader
        title="知识库"
        eyebrow="资料查阅"
        crumbs={[{ label: '知识库', to: '/knowledge' }]}
        description="政策与规范文件统一入口，按分类查阅。"
      />

      <div className="knowledge-grid">
        {sections.map((section) => (
          <Link key={section.key} to={section.to} className="knowledge-card">
            <span className="knowledge-card__icon"><QuickIcon name={section.icon} /></span>
            <span className="knowledge-card__body">
              <span className="knowledge-card__title">{section.label}</span>
              <span className="knowledge-card__desc">{section.description}</span>
            </span>
            <span className="knowledge-card__meta">{section.count} 份文件 →</span>
          </Link>
        ))}
      </div>

      <p className="knowledge-note">示例数据 · 接口接入后自动替换为真实文件</p>
    </main>
  )
}
