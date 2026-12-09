import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/auth-context'
import {
  requestKnowledgeRefresh, UPLOAD_ACCEPT, UPLOAD_HINT, uploadKnowledgeDocument, validateUploadFiles,
  type KnowledgeKind,
} from '../services/knowledgeApi'
import './KnowledgeUpload.css'

type KnowledgeUploadProps = {
  kind: KnowledgeKind
  onClose(): void
  onSuccess(fileName: string): void
  onError(message: string): void
}

/** 文件列表页的上传弹窗：分类随当前页面固定，支持一次选多个常见格式文件 */
export default function KnowledgeUpload({ kind, onClose, onSuccess, onError }: KnowledgeUploadProps) {
  const { user } = useAuth()
  const [title, setTitle] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [submitting, setSubmitting] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    return () => { document.body.style.overflow = previousOverflow }
  }, [])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting])

  async function submit(): Promise<void> {
    if (submitting) return
    const invalid = validateUploadFiles(files)
    if (invalid) {
      onError(invalid)
      return
    }
    // 演示账号没有后端票据，提前拦截，避免 401 事件把用户踢回登录页
    if (user?.demo) {
      onError('演示账号暂不支持上传，请使用真实账号登录后重试')
      return
    }
    setSubmitting(true)
    try {
      await uploadKnowledgeDocument(kind, title, files)
      requestKnowledgeRefresh()
      onSuccess(title.trim())
      onClose()
    } catch (error) {
      onError(error instanceof Error ? error.message : '上传失败，请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  const isPolicy = kind === 'policy'
  const categoryLabel = isPolicy ? '政策文件' : '规范文件'

  return (
    <div className="doc-upload-modal" role="dialog" aria-modal="true" aria-label={`上传${categoryLabel}`}>
      <button type="button" className="doc-upload-modal__scrim" onClick={onClose} aria-label="关闭上传窗口" tabIndex={-1} />
      <div className="doc-upload-modal__dialog">
        <div className="doc-upload-modal__bar">
          <div>
            <strong>上传{categoryLabel}</strong>
            <span>{UPLOAD_HINT}，可一次选择多个文件</span>
          </div>
          <button ref={closeRef} type="button" className="doc-upload-modal__close" onClick={onClose} aria-label="关闭">×</button>
        </div>

        <div className="doc-upload-modal__body">
          <div className="doc-upload-modal__category">
            <span className={`file-lib__kind file-lib__kind--${kind}`}>{categoryLabel}</span>
            <span>当前分类 · {categoryLabel}</span>
          </div>
          <label className="doc-upload-modal__field">
            <span>文件名称</span>
            <input
              className="doc-upload-modal__control"
              value={title}
              maxLength={255}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="请输入文件名称"
            />
          </label>
          <label className="doc-upload-modal__field">
            <span>选择文件（可多选）</span>
            <input
              className="doc-upload-modal__control doc-upload-modal__control--file"
              type="file"
              accept={UPLOAD_ACCEPT}
              multiple
              onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
            />
          </label>
          <p className="doc-upload-modal__hint">
            {files.length
              ? `已选择 ${files.length} 个文件：${files.map((file) => file.name).join('、')}`
              : `${UPLOAD_HINT}，上传后自动加入文件列表`}
          </p>
        </div>

        <div className="doc-upload-modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={submitting}>取消</button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void submit()}
            disabled={submitting || !title.trim() || files.length === 0}
          >
            {submitting ? <><span className="file-lib__spinner" aria-hidden="true" /> 正在上传…</> : '确认上传'}
          </button>
        </div>
      </div>
    </div>
  )
}
