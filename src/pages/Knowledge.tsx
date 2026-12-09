import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import QuickIcon from '../components/QuickIcon'
import { getKnowledgeDocs, useKnowledgeMeta, useKnowledgeVersion } from '../services/knowledgeApi'
import './Knowledge.css'

const sections = [
  {
    key: 'policy',
    label: '政策文件',
    icon: 'policy',
    to: '/policies',
    description: '国家、省、县各级政策与实施意见',
  },
  {
    key: 'standard',
    label: '规范文件',
    icon: 'standard',
    to: '/standards',
    description: '农田建设、施工与验收技术规范',
  },
] as const

/** 知识库入口：政策文件与规范文件两个分类入口，数据同源于 knowledgeApi */
export default function Knowledge() {
  const version = useKnowledgeVersion()
  const meta = useKnowledgeMeta()
  const live = meta.mode === 'live'
  const counts = {
    policy: getKnowledgeDocs('policy', version).length,
    standard: getKnowledgeDocs('standard', version).length,
  }

  return (
    <main className="shell knowledge-page">
      <PageHeader
        title="知识库"
        eyebrow="资料查阅"
        crumbs={[{ label: '知识库' }]}
        description="政策与规范文件统一入口，按分类查阅，支持 PDF 在线预览与下载。"
      />

      <div className="knowledge-grid">
        {sections.map((section) => (
          <Link key={section.key} to={section.to} className="knowledge-card">
            <span className="knowledge-card__icon"><QuickIcon name={section.icon} /></span>
            <span className="knowledge-card__body">
              <span className="knowledge-card__title">{section.label}</span>
              <span className="knowledge-card__desc">{section.description}</span>
            </span>
            <span className="knowledge-card__meta">{counts[section.key]} 份文件 →</span>
          </Link>
        ))}
      </div>

      <p className="knowledge-note">
        {live ? '文件来自服务器，支持 PDF 在线预览与下载' : '本机演示数据 · 真实登录后自动替换为服务器文件'}
      </p>
    </main>
  )
}
