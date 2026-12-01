import { Link } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import QuickIcon from '../components/QuickIcon'
import { policyDocuments, standardDocuments, LEVEL_LABELS, type MockDocument } from '../constant/mockDocuments'
import './ListPage.css'
import './Documents.css'

type DocumentsProps = { kind: 'policy' | 'standard' }

export default function Documents({ kind }: DocumentsProps) {
  const isPolicy = kind === 'policy'
  const docs = isPolicy ? policyDocuments : standardDocuments
  const title = isPolicy ? '政策文件' : '规范文件'
  const backTo = isPolicy ? '/policies' : '/standards'

  function renderItem(doc: MockDocument) {
    return (
      <li key={doc.id}>
        <Link to={`/documents/${doc.id}`} className="list-card panel doc-card">
          <span className="list-card__icon"><QuickIcon name={isPolicy ? 'policy' : 'standard'} /></span>
          <span className="list-card__body">
            <span className="list-card__title">{doc.title}</span>
            <span className="list-card__desc">
              {doc.category ? `${doc.category} · ` : ''}发布于 {doc.publishDate}
            </span>
          </span>
          <span className="doc-card__badge">PDF</span>
          <span className="list-card__arrow" aria-hidden="true">→</span>
        </Link>
      </li>
    )
  }

  return (
    <main className="shell list-page">
      <PageHeader
        title={title}
        eyebrow="常用服务"
        crumbs={[{ label: title, to: backTo }]}
        description={`当前为示例数据（mock），共 ${docs.length} 份 PDF 文件；真实数据后续由数据中台接口替换`}
      />

      <p className="doc-mock-note" role="note">示例数据 · 接口接入后自动替换为真实文件</p>

      {isPolicy ? (
        <ul className="list-page__cards">{docs.map(renderItem)}</ul>
      ) : (
        <div className="doc-levels">
          {([1, 2, 3] as const).map((level) => {
            const levelDocs = docs.filter((doc) => doc.level === level)
            if (levelDocs.length === 0) return null
            return (
              <section className="doc-level" key={level}>
                <h2 className="doc-level__title">
                  <span className="doc-level__badge">{level}</span>
                  {LEVEL_LABELS[level]}
                </h2>
                <ul className="list-page__cards">{levelDocs.map(renderItem)}</ul>
              </section>
            )
          })}
        </div>
      )}
    </main>
  )
}
