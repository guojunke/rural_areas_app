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
  NOTICE_STATUS_LABELS,
  MAX_NOTICE_IMAGE_COUNT,
  canIssueNotice,
  fetchNoticePermissions,
  issueNotice,
  listAllNotices,
  noticeImageUrl,
  prepareNoticeImages,
  validateNoticeImages,
  type NoticeImage,
  type NoticeItem,
  type NoticePermissions,
} from '../services/supervisorNotices'
import './ListPage.css'
import './WorkLogs.css'
import './Notices.css'

function formatDate(value: string): string {
  return value.replace('T', ' ').slice(0, 19)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请稍后重试'
}

/** 监理通知单列表：只有监理可发起，详情中完成回复与审核。 */
export default function Notices() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const demo = Boolean(user?.demo)
  const roleId = user?.roleId
  const catalogVersion = useCatalogVersion()
  void catalogVersion
  const tenderOptions = getTenderOptions()
  const pendingCounts = useTenderPendingCounts(
    tenderOptions.map((option) => option.id),
    'supervisorNotice',
    demo,
  )
  const [selectedTenderIdState, setSelectedTenderId] = useState<number | null>(() => tenderOptions[0]?.id ?? null)
  const selectedTenderId = selectedTenderIdState != null
    && tenderOptions.some((option) => option.id === selectedTenderIdState)
    ? selectedTenderIdState
    : tenderOptions[0]?.id ?? null
  const [permissions, setPermissions] = useState<NoticePermissions>({
    canIssue: false, canReply: false, canReview: false,
  })
  const [rows, setRows] = useState<NoticeItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formImages, setFormImages] = useState<NoticeImage[]>([])
  const [formError, setFormError] = useState('')
  const [processing, setProcessing] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)

  const modalOpen = formOpen || sheetOpen
  const issueAllowed = canIssueNotice(permissions)

  const load = useCallback(async () => {
    if (selectedTenderId == null) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const data = await listAllNotices(demo, roleId, selectedTenderId)
      setRows(data.dataList)
    } catch (caught) {
      setRows([])
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [demo, roleId, selectedTenderId])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    let active = true
    void fetchNoticePermissions(demo).then((value) => {
      if (active) setPermissions(value)
    }).catch(() => {
      if (active) setPermissions({ canIssue: false, canReply: false, canReview: false })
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
    setFormTitle('')
    setFormContent('')
    setFormImages([])
    setFormError('')
    setFormOpen(true)
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const invalid = validateNoticeImages(files, formImages.length)
    if (invalid) {
      setFormError(invalid)
      return
    }
    const room = MAX_NOTICE_IMAGE_COUNT - formImages.length
    setProcessing(true)
    setFormError('')
    try {
      const images = await prepareNoticeImages(files.slice(0, room))
      setFormImages((current) => [...current, ...images])
      if (files.length > room) setFormError(`已达 ${MAX_NOTICE_IMAGE_COUNT} 张上限，仅添加 ${room} 张`)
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
    if (!formTitle.trim()) {
      setFormError('请填写通知事项')
      return
    }
    if (!formContent.trim()) {
      setFormError('请填写通知内容')
      return
    }
    setProcessing(true)
    setFormError('')
    try {
      await issueNotice(demo, { title: formTitle.trim(), content: formContent.trim(), images: formImages }, selectedTenderId)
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
        title="监理通知单"
        eyebrow="通知管理"
        crumbs={[{ label: '监理通知单' }]}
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
            title="暂无监理通知单"
            description={issueAllowed ? '点击「发起通知单」发布第一条通知' : '暂无可查看的通知单'}
            icon="notice-order"
          />
        ) : (
          <ul className="worklogs__list">
            <li className="worklogs__list-head" aria-hidden="true">
              <span>序号</span>
              <span>通知事项</span>
              <span>发起人</span>
            </li>
            {rows.map((row, index) => (
              <li key={row.id}>
                <button
                  type="button"
                  className="worklogs__row"
                  aria-label={`查看第 ${index + 1} 号通知单：${row.title}`}
                  onClick={() => navigate(`/notices/detail/${row.id}?seq=${index + 1}`)}
                >
                  <span className="worklogs__serial">{index + 1}</span>
                  <span className="notices__row-body">
                    <span className="notices__title-line">
                      <strong>{row.title}</strong>
                      <span className={`worklogs__status is-${row.status}`}>{NOTICE_STATUS_LABELS[row.status]}</span>
                    </span>
                    <time dateTime={row.submitTime.replace(' ', 'T')}>{formatDate(row.submitTime)}</time>
                  </span>
                  <span className="worklogs__reporter" title={row.issuerName}>{row.issuerName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {issueAllowed && selectedTenderId != null && (
        <div className="list-page__footer">
          <div className="list-page__footer-inner">
            <button type="button" className="worklogs__create" onClick={openCreate}>
              <span className="worklogs__create-icon"><QuickIcon name="notice" /></span>
              <span>发起通知单</span>
            </button>
          </div>
        </div>
      )}

      {formOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setFormOpen(false)}>
          <div className="worklogs__modal" role="dialog" aria-modal="true" aria-label="发起监理通知单" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__modal-head">
              <strong>发起通知单</strong>
              <button type="button" className="worklogs__modal-close" aria-label="关闭" onClick={() => setFormOpen(false)}>×</button>
            </div>
            <label className="worklogs__field">
              <span>通知事项</span>
              <input value={formTitle} onChange={(event) => setFormTitle(event.target.value)} placeholder="如：K0+120 段路基压实度整改" />
            </label>
            <label className="worklogs__field">
              <span>通知内容</span>
              <textarea value={formContent} rows={6} onChange={(event) => setFormContent(event.target.value)} placeholder="填写通知要求与整改时限" />
            </label>
            <div className="worklogs__field">
              <span>图片（可拍照或从图库选择，选填）</span>
              <div className="worklogs__form-images">
                {formImages.map((image, index) => (
                  <span className="worklogs__form-image" key={image.id ?? `${image.url}-${index}`}>
                    <img src={noticeImageUrl(image)} alt="" onError={handleImageError} />
                    <button type="button" aria-label={`移除图片：${image.name}`} onClick={() => setFormImages((current) => current.filter((_, i) => i !== index))}>×</button>
                  </span>
                ))}
                <button type="button" className="worklogs__image-add" onClick={() => setSheetOpen(true)} disabled={processing || formImages.length >= MAX_NOTICE_IMAGE_COUNT}>
                  {processing ? '处理中…' : '添加图片'}
                </button>
              </div>
            </div>
            {formError && <p className="worklogs__error" role="alert">{formError}</p>}
            <div className="worklogs__modal-actions">
              <button type="button" onClick={() => setFormOpen(false)}>取消</button>
              <button type="button" className="is-primary" onClick={() => void handleSubmit()} disabled={processing}>发布通知</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {sheetOpen && createPortal(
        <div className="worklogs__backdrop" onClick={() => setSheetOpen(false)}>
          <div className="worklogs__sheet" role="dialog" aria-modal="true" aria-label="添加通知图片" onClick={(event) => event.stopPropagation()}>
            <div className="worklogs__sheet-head">
              <strong>添加通知图片</strong>
              <span>单张不超过 10 MB，最多 {MAX_NOTICE_IMAGE_COUNT} 张</span>
            </div>
            <button type="button" onClick={() => { setSheetOpen(false); cameraRef.current?.click() }}>拍照</button>
            <button type="button" onClick={() => { setSheetOpen(false); galleryRef.current?.click() }}>从图库选择</button>
            <button type="button" className="is-cancel" onClick={() => setSheetOpen(false)}>取消</button>
          </div>
        </div>,
        document.body,
      )}

      <input ref={cameraRef} className="worklogs__file-input" type="file" accept="image/*" capture="environment" multiple aria-label="拍照上传通知图片" onChange={(event) => { void handleFiles(event) }} />
      <input ref={galleryRef} className="worklogs__file-input" type="file" accept="image/*" multiple aria-label="从图库选择通知图片" onChange={(event) => { void handleFiles(event) }} />
    </main>
  )
}
