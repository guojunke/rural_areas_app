import { useEffect, useState } from 'react'
import PageHeader from '../components/PageHeader'
import FileLibrary from '../components/FileLibrary'
import KnowledgeUpload from '../components/KnowledgeUpload'
import { useAuth } from '../context/auth-context'
import {
  getKnowledgeDocs, useKnowledgeMeta, useKnowledgeVersion, type KnowledgeKind,
} from '../services/knowledgeApi'
import './ListPage.css'

type DocumentsProps = { kind: KnowledgeKind }

/** 政策 / 规范文件列表页：大标题 + 搜索框 + 文件列表，上传入口在标题右侧 */
export default function Documents({ kind }: DocumentsProps) {
  const { user } = useAuth()
  const version = useKnowledgeVersion()
  const meta = useKnowledgeMeta()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const isPolicy = kind === 'policy'
  const title = isPolicy ? '政策文件' : '规范文件'
  // 上传对全部真实账号开放；后端无上传人字段，删除按角色收紧为超级管理员
  const canManage = Boolean(user && !user.demo)
  const canDelete = Boolean(user && !user.demo && user.roleId === 1)
  const loading = Boolean(user && !user.demo) && !meta.loadedAt
  const docs = getKnowledgeDocs(kind, version)

  return (
    <main className="shell list-page">
      <PageHeader
        title={title}
        eyebrow="知识库"
        crumbs={[{ label: '知识库', to: '/knowledge' }, { label: title }]}
        description={`知识库 · ${title}，支持 PDF 在线预览与附件下载。`}
        action={
          <button type="button" className="btn btn--primary" onClick={() => setUploadOpen(true)}>
            <span aria-hidden="true">＋</span> 上传文件
          </button>
        }
      />

      <FileLibrary docs={docs} kind={kind} loading={loading} canManage={canManage} canDelete={canDelete} />

      {uploadOpen && (
        <KnowledgeUpload
          kind={kind}
          onClose={() => setUploadOpen(false)}
          onSuccess={(fileName) => setToast({ text: `已上传「${fileName}」，正在刷新文件列表…`, tone: 'success' })}
          onError={(message) => setToast({ text: message, tone: 'error' })}
        />
      )}

      {toast && (
        <div className={`file-lib__toast is-${toast.tone}`} role="status" aria-live="polite">
          <span className="file-lib__toast-dot" aria-hidden="true" />
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="关闭提示">×</button>
        </div>
      )}
    </main>
  )
}
