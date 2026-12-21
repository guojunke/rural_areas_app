import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import DocumentViewer from '../components/DocumentViewer'
import AttachmentActionButton from '../components/AttachmentActionButton'
import { isNativeApp } from '../services/attachment'
import type { KnowledgeAttachment, KnowledgeKind } from '../services/knowledgeApi'
import './ListPage.css'
import './DocumentDetail.css'

/** 站内相对路径白名单：只允许跳应用内路由，避免开放重定向到外部域名 */
function safeBack(target: string | null): string {
  if (target && target.startsWith('/') && !target.startsWith('//')) return target
  return '/engineering'
}

const KIND_LABEL: Record<string, string> = {
  engineering: '工程详情',
  policy: '政策文件',
  standard: '规范文件',
}

/**
 * 通用附件查看页：工程资料 / 知识库等任意附件都跳这里。
 * 布局与 documents 详情页一致（预览区 + 操作按钮 + 返回列表），但不依赖知识库文档记录，
 * 附件地址、文件名由路由 query 直接传入。PDF / 图片走在线查看，其他格式提供打开 / 下载。
 */
export default function AttachmentViewer() {
  const [params] = useSearchParams()
  const rawUrl = params.get('url') ?? ''
  const fileName = params.get('name') || '附件'
  const back = safeBack(params.get('back'))
  const kind = (params.get('kind') || 'engineering') as KnowledgeKind | 'engineering'
  const [immersive, setImmersive] = useState(false)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'info' | 'error' } | null>(null)

  // 下载 / 打开结果提示自动消失；浮层定位在吸顶面包屑下方，避免被面包屑遮挡
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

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

  if (!rawUrl) {
    return (
      <main className="shell list-page">
        <PageHeader title="附件" crumbs={[{ label: '文件列表', to: back }]} />
        <EmptyState title="附件地址缺失" description="没有可查看的文件链接" icon="policy" />
      </main>
    )
  }

  const attachment: KnowledgeAttachment = {
    fileName,
    url: rawUrl,
    isPdf: /\.pdf$/i.test(fileName),
    isImage: /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileName),
  }

  const isPlaceholder = !attachment.isPdf && !attachment.isImage
  const isImage = attachment.isImage
  const isPdfEntry = attachment.isPdf && !immersive
  const native = isNativeApp()
  const otherAttachment = Boolean(attachment && !attachment.isPdf && !attachment.isImage)
  const crumbLabel = KIND_LABEL[kind] ?? '文件列表'
  // 占位卡片图标：知识库沿用其分类，工程资料兜底政策图标
  const viewerKind: KnowledgeKind = kind === 'standard' ? 'standard' : 'policy'

  return (
    <main className="shell list-page">
      <PageHeader
        title={fileName}
        titleClassName="page-header__title--file"
        crumbs={[
          { label: crumbLabel, to: back },
          { label: fileName },
        ]}
      />

      <section
        className={`document-preview${isImage ? ' is-image' : isPdfEntry ? ' is-pdf-entry' : ' panel'}${isPlaceholder ? ' is-placeholder' : ''}${immersive ? ' is-immersive' : ''}`}
        aria-label="文件预览"
      >
        <DocumentViewer
          key={attachment.url}
          attachment={attachment}
          kind={viewerKind}
          className="document-preview__viewer"
          immersive={immersive}
          onToggleImmersive={attachment.isPdf ? () => setImmersive((value) => !value) : undefined}
        />
      </section>

      <div className="document-preview__actions">
        {otherAttachment && native && (
          <AttachmentActionButton
            attachment={attachment}
            action="open"
            variant="button"
            label="用其他应用打开"
            onNotice={(text, tone) => setNotice({ text, tone })}
          />
        )}
        <AttachmentActionButton
          attachment={attachment}
          action="download"
          variant="button"
          label="下载文件"
          className={otherAttachment && native ? 'attachment-action--ghost' : undefined}
          onNotice={(text, tone) => setNotice({ text, tone })}
        />
        <Link to={back} className="btn btn--ghost">返回列表</Link>
      </div>
      {notice && (
        <p className={`document-preview__toast is-${notice.tone}`} role="status" aria-live="polite">{notice.text}</p>
      )}
    </main>
  )
}
