import PageHeader from '../components/PageHeader'
import FileLibrary from '../components/FileLibrary'
import { policyDocuments, standardDocuments } from '../constant/mockDocuments'
import './ListPage.css'
import './Documents.css'

type DocumentsProps = { kind: 'policy' | 'standard' }

export default function Documents({ kind }: DocumentsProps) {
  const isPolicy = kind === 'policy'
  const docs = isPolicy ? policyDocuments : standardDocuments
  const title = isPolicy ? '政策文件' : '规范文件'
  const backTo = isPolicy ? '/policies' : '/standards'

  return (
    <main className="shell list-page">
      <PageHeader
        title={title}
        eyebrow="知识库"
        crumbs={[{ label: '知识库', to: '/knowledge' }, { label: title, to: backTo }]}
        description={`当前为示例数据（mock），共 ${docs.length} 份 PDF 文件；真实数据后续由数据中台接口替换`}
      />

      <p className="doc-mock-note" role="note">示例数据 · 接口接入后自动替换为真实文件</p>

      <FileLibrary docs={docs} kind={kind} />
    </main>
  )
}
