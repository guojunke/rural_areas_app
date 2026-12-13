import { useCallback, useEffect, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import QuickIcon from '../components/QuickIcon'
import TenderTabs from '../components/TenderTabs'
import heroImage from '../assets/hero.png'
import { useAuth } from '../context/auth-context'
import { useTenderPendingCounts } from '../hooks/useTenderPendingCounts'
import { useCatalogVersion } from '../services/catalogStore'
import { getTenderOptions } from '../services/tenderOptions'
import {
  LOG_KIND_LABELS,
  LOG_STATUS_LABELS,
  MAX_IMAGE_COUNT,
  canSubmit,
  fetchPermissions,
  imageUrl,
  listAllWorkLogs,
  prepareImages,
  submitWorkLog,
  validateImages,
  type LogKind,
  type WorkLogImage,
  type WorkLogItem,
  type WorkLogPermissions,
} from '../services/workLogs'
import './ListPage.css'
import './WorkLogs.css'

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后重试'
}

/** 施工日志 / 监理日志共用列表页：上报入口 + 全量清单，详情走独立路由。 */
export default function WorkLogs({ kind }: { kind: LogKind }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const demo = Boolean(user?.demo)
  const roleId = user?.roleId
  const catalogVersion = useCatalogVersion()
  void catalogVersion
  const tenderOptions = getTenderOptions()
  const pendingCounts = useTenderPendingCounts(
    tenderOptions.map((option) => option.id),
    kind === 'construction' ? 'constructionLog' : 'supervisionLog',
    demo,
  )
  const [selectedTenderIdState, setSelectedTenderId] = useState<number | null>(() => tenderOptions[0]?.id ?? null)
  const selectedTenderId = selectedTenderIdState != null
    && tenderOptions.some((option) => option.id === selectedTenderIdState)
    ? selectedTenderIdState
    : tenderOptions[0]?.id ?? null
  const [permissions, setPermissions] = useState<WorkLogPermissions>({ canSubmit: [], canReview: [] })
  const [rows, setRows] = useState<WorkLogItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<WorkLogImage[]>([])
  const [formError, setFormError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const modalOpen = formOpen || sheetOpen
  const submitAllowed = canSubmit(permissions, kind)

  const load = useCallback(async () => {
    if (selectedTenderId == null) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await listAllWorkLogs(demo, kind, roleId, selectedTenderId)
      setRows(data.dataList)
    } catch (caught) {
      setRows([])
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [demo, kind, roleId, selectedTenderId])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    let active = true
    void fetchPermissions(demo).then((value) => {
      if (active) setPermissions(value)
    }).catch(() => {
      if (active) setPermissions({ canSubmit: [], canReview: [] })
    })
    return () => {
      active = false
    }
  }, [demo])

  useEffect(() => {
    if (!modalOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (sheetOpen) setSheetOpen(false)
      else setFormOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, sheetOpen])

  function openCreate() {
    setFormContent('')
    setFormImages([])
    setFormError('')
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const invalid = validateImages(files, formImages.length)
    if (invalid) {
      setFormError(invalid)
      return
    }
    const room = MAX_IMAGE_COUNT - formImages.length
    setProcessing(true)
    setFormError('')
    try {
      const images = await prepareImages(files.slice(0, room))
      setFormImages((current) => [...current, ...images])
      if (files.length > room) setFormError(`已达 ${MAX_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
    } catch {
      setFormError('图片处理失败，请重试')
    } finally {
      setProcessing(false)
    }
  }

  async function handleSubmit() {
    if (selectedTenderId == null) {
      setFormError('请先选择标段')
      return
    }
    if (!formContent.trim()) {
      setFormError('请填写日志内容')
      return
    }
    setProcessing(true)
    setFormError('')
    try {
      await submitWorkLog(demo, kind, { content: formContent.trim(), images: formImages }, selectedTenderId)
      setFormOpen(false)
      await load()
    } catch (caught) {
      setFormError(messageOf(caught))
    } finally {
      setProcessing(false)
    }
  }

  function handleImageError(event: SyntheticEvent<HTMLImageElement>) {
    const target = event.currentTarget
    if (target.dataset.fallback) return
    target.dataset.fallback = '1'
    target.src = heroImage
  }

  return (
    <main className="shell list-page worklogs-page list-page--viewport">
      <PageHeader
        title={LOG_KIND_LABELS[kind]}
        eyebrow="工作日志"
        crumbs={[{ label: LOG_KIND_LABELS[kind] }]}
        hideHeading
      />

      <div className="list-page__scroll">
        <TenderTabs
          options={tenderOptions}
          selectedId={selectedTenderId}
          onChange={setSelectedTenderId}
          pendingCounts={pendingCounts}
        />
        {error && <p className="worklogs__error" role="alert">{error}</p>}

        {loading ? (
          <p className="worklogs__loading">加载中…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title={`暂无${LOG_KIND_LABELS[kind]}`}
            description="点击「上报日志」填写文字并添加图片"
            icon="notice"
          />
        ) : (
          <ul className="worklogs__list">
            <li className="worklogs__list-head" aria-hidden="true">
              <span>序号</span>
              <span>上报日期</span>
              <span>上报人</span>
            </li>
            {rows.map((row, index) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="worklogs__row"
                  aria-label={`查看第 ${index + 1} 篇日志详情`}
                  onClick={() => navigate(`/work-logs/detail/${kind}/${row.id}?seq=${index + 1}`)}
                >
                  <span className="worklogs__serial">{index + 1}</span>
                  <span className="worklogs__date-cell">
                    <time className="worklogs__date" dateTime={row.submitTime.replace(' ', 'T')}>{formatDate(row.submitTime)}</time>
                    <span className={`worklogs__status is-${row.status}`}>{LOG_STATUS_LABELS[row.status]}</span>
                  </span>
                  <span className="worklogs__reporter" title={row.reporterName}>{row.reporterName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {submitAllowed && selectedTenderId != null && (
        <div className="list-page__footer">
          <div className="list-page__footer-inner">
            <button type="button" className="worklogs__create" onClick={openCreate}>
              <span className="worklogs__create-icon"><QuickIcon name="notice" /></span>
              <span>上报日志</span>
            </button>
          </div>
        </div>
      )}

      {formOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setFormOpen(false)}>
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label="上报日志" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>上报日志</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>文字内容</span>
              <textarea value={formContent} rows={6} onChange={(event) => setFormContent(event.target.value)} placeholder="填写当天施工/监理情况" />
            </label>
            <div className="worklogs__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="worklogs__form-images">
                {formImages.map((image, index) => (
                  <span className="worklogs__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={imageUrl(image)} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setFormImages((current) => current.filter((_, i) => i !== index))}>×</button>
                  </span>
                ))}
                <button type="button" className="worklogs__image-add" onClick={() => setSheetOpen(true)} disabled={processing || formImages.length >= MAX_IMAGE_COUNT}>
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {formError && <p className="worklogs__error" role="alert">{formError}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setFormOpen(false)}>取消</button>
              <button type="button" className="is-primary" onClick={() => void handleSubmit()} disabled={processing}>提交上报</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="worklogs__sheet" role="dialog" aria-modal="true" aria-label="添加日志图片" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__sheet-head">
              <strong>添加日志图片</strong>
              <span>单张不超过 10 MB，最多 {MAX_IMAGE_COUNT} 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input ref={cameraRef} className="worklogs__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传日志图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="worklogs__file-input" type="file" accept="image/*" multiple aria-label="从图库选择日志图片" onChange={(event) => { void handleFiles(event) }} />
    </main>
  )
}
