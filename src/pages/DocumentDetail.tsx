import { useEffect, useState } from 'react'
import { useAuth } from '../context/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import QuickIcon from '../components/QuickIcon'
import DocumentViewer from '../components/DocumentViewer'
import { LEVEL_LABELS } from '../constant/mockDocuments'
import {
  deleteKnowledgeDocument, downloadKnowledgeAttachment, findKnowledgeDocument,
  requestKnowledgeRefresh, KIND_TYPE, useKnowledgeMeta, useKnowledgeVersion, type KnowledgeDocument,
} from '../services/knowledgeApi'
import './ListPage.css'
import './DocumentDetail.css'

export default function DocumentDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  // 订阅知识库版本：上传/删除刷新后详情页自动同步
  const knowledgeVersion = useKnowledgeVersion()
  const meta = useKnowledgeMeta()
  const { user } = useAuth()
  const [attachIndex, setAttachIndex] = useState(0)
  const [downloading, setDownloading] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'info' | 'error' } | null>(null)
  /** PDF 沉浸全屏：只切换外层样式，阅读器仍是同一实例，不会重新解析 PDF */
  const [immersive, setImmersive] = useState(false)
  const doc = id ? findKnowledgeDocument(id, knowledgeVersion) : undefined
  const loading = Boolean(user && !user.demo) && !meta.loadedAt

  useEffect(() => {
    if (!immersive) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setImmersive(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [immersive])

  if (!doc && loading) {
    return (
      <main className="shell list-page">
        <PageHeader title="文件加载中" crumbs={[{ label: '知识库', to: '/knowledge' }]} />
        <EmptyState title="正在加载文件" description="正在从服务器同步知识库文件" icon="policy" />
      </main>
    )
  }

  if (!doc) {
    return (
      <main className="shell list-page">
        <PageHeader title="文件不存在" crumbs={[{ label: '知识库', to: '/knowledge' }, { label: '未找到' }]} />
        <EmptyState title="未找到该文件" description="可能链接有误，或该记录已被删除" icon="policy" />
      </main>
    )
  }

  // 后端无上传人字段，删除按角色收紧为超级管理员（含超管兜底）
  const canDelete = Boolean(user && !user.demo && user.roleId === 1)
  const isPolicy = doc.kind === 'policy'
  const backTo = isPolicy ? '/policies' : '/standards'
  // 后端原始 type（政策 / 标段规范）统一展示为知识库分类名，mock 的细分分类保留
  const category = doc.category === KIND_TYPE[doc.kind]
    ? (isPolicy ? '政策文件' : '规范文件')
    : doc.category ?? (doc.level ? LEVEL_LABELS[doc.level] : '未分类')
  const attachment = doc.attachments[attachIndex]
  // 不支持在线查看 / 无附件时预览区按内容收缩，避免固定视口高度造成大块留白
  const isPlaceholder = !attachment || (!attachment.isPdf && !attachment.isImage)
  const isImage = attachment?.isImage ?? false
  const isPdfEntry = attachment?.isPdf === true && !immersive

  async function handleDownload(target: KnowledgeDocument): Promise<void> {
    if (downloading) return
    const current = target.attachments[attachIndex] ?? target.attachments[0]
    if (!current) {
      setNotice({ text: target.source === 'demo' ? '演示数据没有可下载的附件' : '该文件暂无附件', tone: 'error' })
      return
    }
    setDownloading(true)
    setNotice({ text: `正在下载：${current.fileName}`, tone: 'info' })
    try {
      const outcome = await downloadKnowledgeAttachment(current)
      setNotice(
        outcome === 'saved'
          ? { text: `已开始下载：${current.fileName}`, tone: 'success' }
          : outcome === 'opened'
            ? { text: `已在新窗口打开：${current.fileName}`, tone: 'info' }
            : { text: `下载失败：${current.fileName}`, tone: 'error' },
      )
    } catch {
      setNotice({ text: '下载失败，请稍后重试', tone: 'error' })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <main className="shell list-page">
      <PageHeader
        title={doc.title}
        titleClassName="page-header__title--file"
        eyebrow="知识库"
        crumbs={[
          { label: '知识库', to: '/knowledge' },
          { label: isPolicy ? '政策文件' : '规范文件', to: backTo },
          { label: doc.title },
        ]}
      />

      {/* 多附件时把切换放在预览上方，进入页面即可选择要看的文件 */}
      {doc.attachments.length > 1 && (
        <div className="document-preview__attachments is-top" role="group" aria-label="附件列表">
          {doc.attachments.map((item, index) => (
            <button
              type="button"
              key={`${item.fileName}-${index}`}
              className={index === attachIndex ? 'is-active' : ''}
              onClick={() => { setAttachIndex(index); setImmersive(false) }}
            >{item.fileName}</button>
          ))}
        </div>
      )}

      <section className={`document-preview${isImage ? ' is-image' : isPdfEntry ? ' is-pdf-entry' : ' panel'}${isPlaceholder ? ' is-placeholder' : ''}${immersive ? ' is-immersive' : ''}`} aria-label="文件预览">
        {attachment ? (
          <DocumentViewer
            key={attachment.url}
            attachment={attachment}
            kind={doc.kind}
            className="document-preview__viewer"
            immersive={immersive}
            onToggleImmersive={attachment.isPdf ? () => setImmersive((value) => !value) : undefined}
          />
        ) : (
          <div className="document-preview__mock" role="status">
            <span className="document-preview__icon"><QuickIcon name={isPolicy ? 'policy' : 'standard'} /></span>
            <p className="document-preview__title">
              {doc.source === 'demo' ? '演示数据无附件' : '该文件暂无附件'}
            </p>
            <p className="document-preview__desc">新上传的文件会自动同步附件，PDF 和图片可在线查看。</p>
          </div>
        )}
      </section>

      <div className="document-preview__actions">
        <button
          type="button"
          className="btn btn--primary"
          disabled={doc.attachments.length === 0 || downloading}
          aria-busy={downloading}
          aria-label={attachment ? `下载 ${attachment.fileName}` : '下载文件'}
          title={attachment?.fileName}
          onClick={() => void handleDownload(doc)}
        >
          {downloading
            ? <><span className="file-lib__spinner" aria-hidden="true" /> 正在下载…</>
            : '↓ 下载文件'}
        </button>
        {canDelete && doc.source === 'live' && (
          <button
            type="button"
            className="btn btn--ghost document-preview__delete"
            onClick={() => void (async () => {
              if (!window.confirm(`确认删除「${doc.title}」及其全部附件？`)) return
              try {
                await deleteKnowledgeDocument(doc)
                requestKnowledgeRefresh()
                navigate(backTo)
              } catch (error) {
                setNotice({ text: error instanceof Error ? error.message : '删除失败，请稍后重试', tone: 'error' })
              }
            })()}
          >删除文件</button>
        )}
        <Link to={backTo} className="btn btn--ghost">返回列表</Link>
      </div>
      {notice && <p className={`document-preview__message is-${notice.tone}`} role="status" aria-live="polite">{notice.text}</p>}

      {/* 元信息退到次要位置：查看优先，避免字段表格把预览挤出首屏 */}
      <div className="document-detail__info">
        <h2 className="document-detail__subhead">文件信息</h2>
        <FieldGrid
          fields={[
            { label: '文件名称', value: doc.title, wide: true, className: 'document-preview__filename' },
            { label: '文件类型', value: doc.fileType },
            { label: '发布日期', value: doc.publishDate || '—' },
            { label: '分类', value: category },
          ]}
        />
      </div>

      {doc.source === 'demo' && <p className="doc-mock-note" role="note">本机演示数据 · 真实登录后自动替换为服务器文件</p>}
    </main>
  )
}
