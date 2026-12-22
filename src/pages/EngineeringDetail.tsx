import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import DetailTabs, { type DetailTab } from '../components/DetailTabs'
import EngineeringProgress from '../components/EngineeringProgress'
import NodeApprovalFlow from '../components/NodeApprovalFlow'
import QuickIcon from '../components/QuickIcon'
import LocationMap, { type MapPoint } from '../components/LocationMap'
import EngineeringPhotos from '../components/EngineeringPhotos'
import MediaLightbox from '../components/MediaLightbox'
import type { MediaItem } from '../components/media'
import { useAuth } from '../context/auth-context'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { assetUrl, ENGINEERING_TYPE_LABELS, engineeringTypeLabel } from '../constant/business'
import { amapNavigationUrl, getCurrentPosition, openAmapNavigation } from '../services/amap'
import { engineeringPosition, saveEngineeringPosition, type GeoPosition } from '../services/position'
import { IMAGE_KIND_LABELS } from '../services/engineeringImages'
import AttachmentActionButton from '../components/AttachmentActionButton'
import { useCatalogMeta } from '../services/catalogStore'
import {
  canEditEngineering,
  clearEngineeringNotice,
  consumeEngineeringNotice,
  updateEngineeringDetails,
  type EngineeringDetailsPatch,
} from '../services/engineeringUpdate'
import { tenderEngineeringPath, tenderListPath, attachmentViewerPath, engineeringDetailPath } from '../router/paths'
import './ListPage.css'
import './EngineeringDetail.css'

type ResourceRow = {
  id: number
  business_type?: string | null
  title?: string | null
  file_name?: string | null
  type?: string | null
  remark?: string | null
  file_size?: number | null
  content_type?: string | null
  image_kind?: 'environment' | 'drawing' | 'icon' | null
  /** file_attachment 的下载地址（免鉴权），图片分组用它做缩略图与全屏预览 */
  stored_path?: string | null
}

type Notice = { text: string; ok: boolean }

function fileNatureLabel(contentType?: string | null, fileName?: string | null): string {
  const mime = contentType?.toLowerCase() ?? ''
  if (mime.startsWith('image/')) return '图片'
  if (mime === 'application/pdf') return 'PDF'
  if (mime.includes('word')) return 'Word 文档'
  if (mime.includes('excel') || mime.includes('spreadsheet')) return 'Excel 表格'
  if (mime.startsWith('text/')) return '文本文件'
  const extension = fileName?.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
  if (extension === 'pdf') return 'PDF'
  if (['doc', 'docx'].includes(extension ?? '')) return 'Word 文档'
  if (['xls', 'xlsx'].includes(extension ?? '')) return 'Excel 表格'
  return extension ? `${extension.toUpperCase()} 文件` : '附件'
}

function extOfFile(fileName?: string | null): string {
  return fileName?.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? ''
}

/** 列表左侧角标：扩展名大写，未知给 FILE */
function extLabel(row: ResourceRow): string {
  const ext = extOfFile(row.file_name)
  return ext ? ext.toUpperCase() : 'FILE'
}

/** 编辑表单：与后端 ProjectTypeUpdateRequest 的详情字段一一对应 */
type EngineeringForm = {
  name: string
  type: string
  standards: string
  quantity: string
  contractPrice: string
  description: string
}

const TYPE_OPTIONS = Object.entries(ENGINEERING_TYPE_LABELS)

/**
 * 资料页「工程图片」：缩略图网格 + 复用全屏看图组件。
 * 地址直接取目录数据的 stored_path（/file/download 免鉴权），与概览页
 * EngineeringPhotos 同源；只在本组件内持有预览态，切走页签即自动关闭。
 */
function EngineeringResourceImages({ rows, engineeringId, engineeringName }: {
  rows: ResourceRow[]
  engineeringId: number
  engineeringName: string
}) {
  const [preview, setPreview] = useState<MediaItem | null>(null)
  const [failed, setFailed] = useState<Record<string, boolean>>({})

  if (rows.length === 0) return <EmptyState title="暂无数据" compact icon="notice" />

  return (
    <>
      <ul className="eng-resource-images">
        {rows.map((row) => {
          const fileName = row.file_name ?? '未命名'
          const rowKey = String(row.id ?? fileName)
          const label = (row.image_kind ? IMAGE_KIND_LABELS[row.image_kind] : undefined) ?? '服务器图片'
          const url = row.stored_path ? assetUrl(row.stored_path) : ''
          return (
            <li className="eng-resource-images__item" key={rowKey}>
              <button
                type="button"
                className={`eng-resource-images__thumb${failed[rowKey] ? ' is-failed' : ''}`}
                aria-label={`查看图片：${label} · ${fileName}`}
                title="点击全屏查看"
                onClick={() => url && setPreview({
                  url,
                  kind: 'image',
                  alt: `${engineeringName} · ${label}`,
                  businessType: 'project_type_icon',
                  businessId: engineeringId,
                  fileName,
                })}
              >
                {url ? (
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    onError={() => setFailed((current) => ({ ...current, [rowKey]: true }))}
                  />
                ) : (
                  <span className="eng-resource-images__placeholder" aria-hidden="true" />
                )}
              </button>
              <span className="eng-resource-images__caption" title={fileName}>{label}</span>
            </li>
          )
        })}
      </ul>
      {preview && <MediaLightbox item={preview} onClose={() => setPreview(null)} />}
    </>
  )
}

function formatPosition(position: GeoPosition): string {
  return `经度 ${position.lng.toFixed(6)}，纬度 ${position.lat.toFixed(6)}`
}

type PositionState = {
  id: number
  position: GeoPosition | null
  locating: boolean
}

type PositionToast = {
  text: string
  ok: boolean
}

export default function EngineeringDetail() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const catalogMeta = useCatalogMeta()
  // 关联资料只认服务器目录数据；演示/接口失败回落 mock 时不当成真实资料展示
  const live = catalogMeta.mode === 'live'
  const engineeringId = Number(id)
  const engineering = alive(DB_DATA.project_type).find((row) => row.id === engineeringId)

  // 更新成功后目录刷新会重挂载子树，结果由更新服务的模块级一次性消息带过来
  const [notice, setNotice] = useState<Notice | null>(() => consumeEngineeringNotice())
  const [downloadNotice, setDownloadNotice] = useState('')
  // 编辑面板打开时才按当前行初始化表单，切换工程无需额外同步 effect
  const [form, setForm] = useState<EngineeringForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [positionState, setPositionState] = useState<PositionState>({
    id: engineeringId, position: null, locating: false,
  })
  const stateMatches = positionState.id === engineeringId
  const currentPosition = stateMatches ? positionState.position : null
  const locating = stateMatches ? positionState.locating : false
  // 位置上传结果用自动消失的浮层 Toast 提示，不再常驻页面；3.2 秒后自动清空
  const [positionToast, setPositionToast] = useState<PositionToast | null>(null)
  useEffect(() => {
    if (!positionToast) return
    const timer = window.setTimeout(() => setPositionToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [positionToast])
  useEffect(() => {
    if (!downloadNotice) return
    const timer = window.setTimeout(() => setDownloadNotice(''), 3200)
    return () => window.clearTimeout(timer)
  }, [downloadNotice])
  const canEdit = canEditEngineering()
  const canUpdatePosition = typeof user?.roleId === 'number'
    ? user.roleId === 3
    : user?.roleName === '施工单位'
  const handleLocated = useCallback((position: GeoPosition) => {
    setPositionState((state) => state.id === engineeringId
      ? { ...state, position }
      : { id: engineeringId, position, locating: false })
  }, [engineeringId])

  // 坐标来自服务器整树数据（catalogApi 已交换经纬度语义），随渲染读取；
  // 依赖用经纬度原语稳定地图引用
  const savedPosition = engineering ? engineeringPosition(engineering) : null
  const savedLng = savedPosition?.lng
  const savedLat = savedPosition?.lat
  const mapPoints = useMemo<MapPoint[]>(() => (
    engineering && savedLng != null && savedLat != null
      ? [{
          id: engineering.id, name: engineering.name, type: engineering.type,
          tenderId: engineering.tender_id, projectId: engineering.project_id,
          lng: savedLng, lat: savedLat,
        }]
      : []
  ), [engineering, savedLng, savedLat])

  if (!engineering) {
    return (
      <main className="shell list-page">
        <PageHeader title="工程不存在" crumbs={[{ label: '工程量', to: '/engineering' }, { label: '未找到' }]} />
        <EmptyState title="未找到该工程量" description="可能已被删除或链接有误" icon="road" />
      </main>
    )
  }

  const activeEngineering = engineering
  const project = alive(DB_DATA.project).find((row) => row.id === engineering.project_id)
  const tender = alive(DB_DATA.tender).find((row) => row.id === engineering.tender_id)

  // 从「标段 → 工程列表」进入时，面包屑沿原路径返回；否则保持工程量列表路径
  const tenderParam = Number(params.get('tender'))
  const typeParam = params.get('type')
  const contextType = typeParam === engineering.type ? typeParam : ''
  const crumbs = tender && tenderParam === tender.id
    ? [
      { label: '标段情况', to: tenderListPath() },
      ...(contextType ? [{ label: `${engineeringTypeLabel(contextType)}工程标段`, to: tenderListPath(contextType) }] : []),
      { label: tender.tender_name, to: `/tenders/${tender.id}` },
      {
        label: contextType ? `${engineeringTypeLabel(contextType)}工程列表` : '工程列表',
        to: tenderEngineeringPath(tender.id, contextType || undefined),
      },
      { label: engineering.name },
    ]
    : [
      { label: '工程量', to: '/engineering' },
      ...(project ? [{ label: project.project_name, to: `/projects/${project.id}` }] : []),
      ...(tender ? [{ label: tender.tender_name, to: `/tenders/${tender.id}` }] : []),
      { label: engineering.name },
    ]

  // 关联资料不使用 mock：只有目录来自服务器（live）时才读取，服务器没数据就展示空状态
  // const documents = live
  //   ? byField(DB_DATA.tender_data, 'tender_id', engineering.tender_id).filter((row) => row.is_deleted !== 1)
  //   : []
  const allRows = live
    ? byField(DB_DATA.file_attachment, 'business_id', engineering.id)
    : []
  // 分组按业务类型，而不是按文件 MIME：复验报告（recheck_report）即使是图片 / 扫描件也归「关联资料」，
  // 现场照片 / 设计图纸（project_type_icon）归「工程图片」；避免报告图片被误抽到图片组、资料组变空。
  const RECHECK_BIZ = 'project_type_recheck_report'
  const IMAGE_BIZ = 'project_type_icon'
  const recheckReports = allRows.filter((row) => row.business_type === RECHECK_BIZ)
  const attachments = allRows.filter((row) => row.business_type === IMAGE_BIZ)

  const resourceGroups = [
    { label: '关联资料', rows: [ ...recheckReports] as ResourceRow[], images: false },
    { label: '工程图片', rows: attachments as ResourceRow[], images: true },
  ]
  const resourceTotal = resourceGroups.reduce((sum, group) => sum + group.rows.length, 0)

  async function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form) return
    const name = form.name.trim()
    if (!name) {
      setNotice({ text: '工程名称不能为空', ok: false })
      return
    }
    setSaving(true)
    clearEngineeringNotice()
    try {
      const patch: EngineeringDetailsPatch = {
        name,
        type: form.type,
        standards: form.standards,
        quantity: form.quantity,
        contractPrice: form.contractPrice.trim() === '' ? null : Number(form.contractPrice),
        description: form.description,
      }
      if (patch.contractPrice != null && !Number.isFinite(patch.contractPrice)) {
        throw new Error('综合单价必须是数字')
      }
      await updateEngineeringDetails(activeEngineering, patch, '工程详情已保存到服务器，正在刷新')
      setForm(null)
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : '保存失败，请稍后重试', ok: false })
    } finally {
      setSaving(false)
    }
  }

  async function handleUploadPosition() {
    if (!canEdit) {
      setPositionState((state) => ({ ...state, id: engineeringId, locating: false }))
      setPositionToast({ text: '请使用真实账号登录后更新位置', ok: false })
      return
    }
    setPositionState((state) => ({ ...state, id: engineeringId, locating: true }))
    try {
      const position = currentPosition ?? await getCurrentPosition()
      await saveEngineeringPosition(activeEngineering, position)
      setPositionState((state) => ({ ...state, id: engineeringId, position, locating: false }))
      setPositionToast({ text: '位置已保存到服务器，并同步到首页地图', ok: true })
    } catch (error) {
      setPositionState((state) => ({
        ...state,
        id: engineeringId,
        locating: false,
      }))
      setPositionToast({
        text: `更新位置失败：${error instanceof Error ? error.message : '请稍后重试'}`,
        ok: false,
      })
    }
  }

  function renderResourceDocs(rows: ResourceRow[]) {
    if (rows.length === 0) return <EmptyState title="暂无数据" compact icon="notice" />
    const tenderParam = params.get('tender')
    const backPath = engineeringDetailPath(engineeringId, tenderParam ? Number(tenderParam) : undefined, params.get('type') ?? undefined)
    return (
      <ul className="eng-resource-list">
        {rows.map((row) => {
          const rawTitle = row.title ?? row.file_name ?? '未命名'
          const baseName = rawTitle.replace(/\.[^.]+$/, '')
          const title = /^[0-9a-f]{16,}$/i.test(baseName)
            ? `${baseName.slice(0, 8)}…${rawTitle.match(/\.[^.]+$/)?.[0] ?? ''}`
            : rawTitle
          const metaFallback = [row.type ?? '未分类', row.remark].filter(Boolean).join(' · ')
          const meta = row.stored_path
            ? `${fileNatureLabel(row.content_type, row.file_name)} · 服务器附件`
            : row.file_size != null
              ? `${(row.file_size / 1024 / 1024).toFixed(2)} MB · ${row.content_type ?? '附件'}`
              : metaFallback
          const url = row.stored_path ? assetUrl(row.stored_path) : ''
          const attachment = {
            fileName: row.file_name ?? '附件',
            url,
            isPdf: /\.pdf$/i.test(row.file_name ?? ''),
            isImage: /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(row.file_name ?? ''),
          }
          const key = `${row.business_type ?? 'tender_data'}-${row.id}`
          const openViewer = () => {
            if (!url) return
            navigate(attachmentViewerPath({ url, fileName: row.file_name ?? title, back: backPath, kind: 'engineering' }))
          }
          return (
            <li key={key} className="eng-resource-doc">
              <button
                type="button"
                className="eng-resource-doc__open"
                onClick={openViewer}
                aria-label={`查看：${title}`}
                title={`查看：${title}`}
              >
                <span className="eng-resource-doc__thumb">{extLabel(row)}</span>
                <span className="eng-resource-doc__main">
                  <span className="eng-resource-doc__name" title={title}>{title}</span>
                  <span className="eng-resource-doc__meta">{meta}</span>
                </span>
              </button>
              <div className="eng-resource-doc__actions">
                <AttachmentActionButton
                  attachment={attachment}
                  disabled={!url}
                  onNotice={(text) => setDownloadNotice(text)}
                />
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  const tabs: DetailTab[] = [
    {
      id: 'overview',
      label: '概览',
      content: (
        <div className="eng-overview">
          {notice && (
            <p className={`eng-update-notice${notice.ok ? '' : ' is-error'}`} role="status">
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="关闭提示">×</button>
            </p>
          )}
          <div className="eng-overview__head">
            <h3>工程信息</h3>
            {/* <button
              type="button"
              className="eng-overview__edit"
              onClick={() => { setForm(toForm(activeEngineering)); setNotice(null) }}
              disabled={!canEdit || saving}
              title={canEdit ? '编辑工程详情并保存到服务器' : '请使用真实账号登录后编辑'}
            >编辑详情</button> */}
          </div>
          <div className="eng-overview__stats">
            <div><span>工程类型</span><strong>{engineeringTypeLabel(engineering.type)}</strong></div>
            <div><span>规格</span><strong>{engineering.standards ?? '—'}</strong></div>
            <div><span>数量</span><strong>{engineering.quantity ?? '—'}</strong></div>
            <div><span>综合单价</span><strong className="tabular">{engineering.contract_price != null ? `${engineering.contract_price.toFixed(2)} 元` : '—'}</strong></div>
          </div>
          <FieldGrid
            fields={[
              { label: '所属项目区', value: project?.project_name ?? '未关联' },
              { label: '所属标段', value: tender?.tender_name ?? '未关联' },
              { label: '坐标', value: savedPosition ? formatPosition(savedPosition) : null },
              { label: '创建时间', value: engineering.gmt_create },
              { label: '描述', value: engineering.description, wide: true },
            ]}
          />
          <section className="eng-position" aria-label="工程位置">
            <div className="eng-position__head">
              <h3>工程位置</h3>
              <span className="eng-position__badge">{savedPosition ? '已记录坐标' : '暂无坐标'}</span>
              {savedPosition && (
                <a
                  className="eng-position__nav"
                  href={amapNavigationUrl(savedPosition, engineering.name)}
                  onClick={(event) => {
                    // 壳内交给原生：装了高德直接拉起导航，没装原生自动降级网页版；
                    // 其它环境走高德官方落地页（href 同时作为无 JS 时的兜底）。
                    if (openAmapNavigation(savedPosition, engineering.name)) event.preventDefault()
                  }}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="在高德地图中导航到当前工程"
                  title="在高德地图中导航"
                >
                  <QuickIcon name="navigation" />
                  导航
                </a>
              )}
            </div>
            <LocationMap
              points={mapPoints}
              center={savedPosition ? [savedPosition.lng, savedPosition.lat] : undefined}
              zoom={savedPosition ? 15 : undefined}
              autoLocate={!savedPosition}
              onLocate={handleLocated}
              compact
              nameLinkToDetail={false}
              ariaLabel={`${engineering.name}位置地图`}
            />
            <div className="eng-position__footer">
              <p className="eng-position__info" role="status">
                {savedPosition
                  ? `工程坐标：${formatPosition(savedPosition)}`
                  : currentPosition
                    ? `工程暂无坐标，当前显示设备位置：${formatPosition(currentPosition)}`
                    : '工程暂无坐标，正在获取当前位置；也可点击下方按钮重试'}
              </p>
              {canUpdatePosition && (
                <button
                  type="button"
                  className="eng-position__upload"
                  onClick={handleUploadPosition}
                  disabled={locating || !canEdit}
                  title={canEdit ? '把当前位置写入服务器' : '请使用真实账号登录后更新位置'}
                >
                  {locating ? '正在保存位置…' : '更新上传当前位置'}
                </button>
              )}
            </div>
          </section>
          <EngineeringPhotos engineering={activeEngineering} />
        </div>
      ),
    },
    { id: 'progress', label: '施工进度', content: <EngineeringProgress engineeringId={engineering.id} /> },
    {
      id: 'flow',
      label: '节点报验',
      content: (
        <NodeApprovalFlow
          engineeringId={engineering.id}
          tenderId={engineering.tender_id}
          tenderName={alive(DB_DATA.tender).find((row) => row.id === engineering.tender_id)?.tender_name ?? '未设置标段'}
        />
      ),
    },
    {
      id: 'resources',
      label: '资料',
      badge: resourceTotal,
      content: (
        <div className="eng-resources">
          {downloadNotice && (
            <p className="eng-resource-notice" role="status" aria-live="polite">{downloadNotice}</p>
          )}
          {resourceGroups.map((group) => (
            <section key={group.label}>
              <h3>{group.label}<span className="tabular">{group.rows.length}</span></h3>
              {group.images
                ? (
                  <EngineeringResourceImages
                    rows={group.rows}
                    engineeringId={engineering.id}
                    engineeringName={engineering.name}
                  />
                )
                : renderResourceDocs(group.rows)}
            </section>
          ))}
        </div>
      ),
    },
  ]

  return (
    <main className="shell list-page">
      <PageHeader
        title={engineering.name}
        eyebrow="工程详情"
        crumbs={crumbs}
        description={`${engineeringTypeLabel(engineering.type)} · ${engineering.standards ?? '规格未填'}`}
      />
      <DetailTabs tabs={tabs} storageKey={`detail-tab-engineering-${engineering.id}`} />

      {positionToast && (
        <div
          className={`eng-toast is-${positionToast.ok ? 'success' : 'error'}`}
          role="status"
          aria-live="polite"
        >
          <span className="eng-toast__dot" aria-hidden="true" />
          <span>{positionToast.text}</span>
          <button type="button" onClick={() => setPositionToast(null)} aria-label="关闭提示">×</button>
        </div>
      )}

      {form && createPortal(
        <div className="eng-edit__backdrop" onClick={() => { if (!saving) setForm(null) }}>
          <form
            className="eng-edit__sheet"
            role="dialog"
            aria-modal="true"
            aria-label="编辑工程详情"
            onSubmit={handleSaveDetails}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="eng-edit__head">
              <strong>编辑工程详情</strong>
              <span>保存后写入服务器，并从服务器刷新；图片上传保持独立入口</span>
            </div>
            <div className="eng-edit__grid">
              <label className="eng-edit__field">
                <span>工程名称 <i aria-hidden="true">*</i></span>
                <input
                  value={form.name}
                  maxLength={128}
                  required
                  aria-label="工程名称"
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </label>
              <label className="eng-edit__field">
                <span>工程类型</span>
                <select
                  value={form.type}
                  aria-label="工程类型"
                  onChange={(event) => setForm({ ...form, type: event.target.value })}
                >
                  {TYPE_OPTIONS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </label>
              <label className="eng-edit__field">
                <span>规格</span>
                <input value={form.standards} aria-label="规格" onChange={(event) => setForm({ ...form, standards: event.target.value })} />
              </label>
              <label className="eng-edit__field">
                <span>数量</span>
                <input value={form.quantity} aria-label="数量" onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
              </label>
              <label className="eng-edit__field">
                <span>综合单价（元）</span>
                <input
                  type="number"
                  step="0.01"
                  value={form.contractPrice}
                  aria-label="综合单价"
                  onChange={(event) => setForm({ ...form, contractPrice: event.target.value })}
                />
              </label>
              <label className="eng-edit__field eng-edit__field--wide">
                <span>描述</span>
                <textarea
                  rows={3}
                  value={form.description}
                  aria-label="描述"
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </label>
            </div>
            <div className="eng-edit__actions">
              <button type="submit" className="eng-edit__submit" disabled={saving}>
                {saving ? '正在保存…' : '保存到服务器'}
              </button>
              <button type="button" className="eng-edit__cancel" onClick={() => setForm(null)} disabled={saving}>取消</button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </main>
  )
}
