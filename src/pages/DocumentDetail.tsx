import { Link, useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import QuickIcon from '../components/QuickIcon'
import { findDocument, LEVEL_LABELS } from '../constant/mockDocuments'
import './ListPage.css'
import './Documents.css'
import './DocumentDetail.css'

export default function DocumentDetail() {
  const { id } = useParams()
  const doc = id ? findDocument(id) : undefined

  if (!doc) {
    return (
      <main className="shell list-page">
        <PageHeader title="文件不存在" crumbs={[{ label: '知识库', to: '/knowledge' }, { label: '政策文件', to: '/policies' }, { label: '未找到' }]} />
        <EmptyState title="未找到该文件" description="可能链接有误" icon="policy" />
      </main>
    )
  }

  const isPolicy = doc.id.startsWith('pol-')
  const backTo = isPolicy ? '/policies' : '/standards'

  return (
    <main className="shell list-page">
      <PageHeader
        title={doc.title}
        eyebrow="知识库"
        crumbs={[
          { label: '知识库', to: '/knowledge' },
          { label: isPolicy ? '政策文件' : '规范文件', to: backTo },
          { label: doc.title },
        ]}
      />

      <FieldGrid
        fields={[
          { label: '文件名称', value: doc.title, wide: true },
          { label: '文件类型', value: doc.fileType.toUpperCase() },
          { label: '发布日期', value: doc.publishDate },
          { label: '分类', value: doc.category ?? (doc.level ? LEVEL_LABELS[doc.level] : '未分类') },
        ]}
      />

      <section className="document-preview panel" aria-label="文件预览">
        {doc.url ? (
          <iframe src={doc.url} title={doc.title} className="document-preview__frame" />
        ) : (
          <div className="document-preview__mock" role="status">
            <span className="document-preview__icon"><QuickIcon name="policy" /></span>
            <p className="document-preview__title">PDF 预览占位</p>
            <p className="document-preview__desc">当前为 mock 数据，接口接入后可在线预览真实文件。</p>
          </div>
        )}
      </section>

      <Link to={backTo} className="btn btn--ghost document-preview__back">返回列表</Link>
    </main>
  )
}
