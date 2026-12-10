import PageHeader from '../components/PageHeader'
import FileLibrary from '../components/FileLibrary'
import { useAuth } from '../context/auth-context'
import {
  getKnowledgeDocs, useKnowledgeMeta, useKnowledgeVersion, type KnowledgeKind,
} from '../services/knowledgeApi'
import './ListPage.css'

type DocumentsProps = { kind: KnowledgeKind }

/** 政策 / 规范文件列表页：大标题 + 搜索框 + 文件列表 */
export default function Documents({ kind }: DocumentsProps) {
  const { user } = useAuth()
  const version = useKnowledgeVersion()
  const meta = useKnowledgeMeta()

  const isPolicy = kind === 'policy'
  const title = isPolicy ? '政策文件' : '规范文件'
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
      />

      <FileLibrary docs={docs} kind={kind} loading={loading} canDelete={canDelete} />
    </main>
  )
}
