import { useCallback, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import PageHeader from '../components/PageHeader'
import EmptyState from '../components/EmptyState'
import FieldGrid from '../components/FieldGrid'
import DetailTabs, { type DetailTab } from '../components/DetailTabs'
import EngineeringProgress from '../components/EngineeringProgress'
import ProgressFlow from '../components/ProgressFlow'
import QuickIcon from '../components/QuickIcon'
import LocationMap, { type MapPoint } from '../components/LocationMap'
import EngineeringPhotos from '../components/EngineeringPhotos'
import { DB_DATA, alive, byField } from '../constant/rural_areas-data'
import { MOCK_FLOW_STAGE_INDEX, engineeringTypeLabel } from '../constant/business'
import { amapNavigationUrl, getCurrentPosition } from '../services/amap'
import { engineeringPosition, saveEngineeringPosition, type GeoPosition } from '../services/position'
import { tenderEngineeringPath, tenderListPath } from '../router/paths'
import './ListPage.css'
import './EngineeringDetail.css'

type ResourceRow = {
  id: number
  title?: string | null
  file_name?: string | null
  type?: string | null
  remark?: string | null
  file_size?: number | null
  content_type?: string | null
}

function formatPosition(position: GeoPosition): string {
  return `经度 ${position.lng.toFixed(6)}，纬度 ${position.lat.toFixed(6)}`
}

type PositionState = {
  id: number
  position: GeoPosition | null
  message: string
  locating: boolean
}

export default function EngineeringDetail() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const engineeringId = Number(id)
  const engineering = alive(DB_DATA.project_type).find((row) => row.id === engineeringId)
  // 定位结果按工程 id 存放，切换工程时旧状态自动失效，无需额外的重置 effect
  const [positionState, setPositionState] = useState<PositionState>({
    id: engineeringId, position: null, message: '', locating: false,
  })
  const stateMatches = positionState.id === engineeringId
  const currentPosition = stateMatches ? positionState.position : null
  const positionMessage = stateMatches ? positionState.message : ''
  const locating = stateMatches ? positionState.locating : false
  const handleLocated = useCallback((position: GeoPosition) => {
    setPositionState((state) => state.id === engineeringId
      ? { ...state, position }
      : { id: engineeringId, position, message: '', locating: false })
  }, [engineeringId])

  // 坐标来自静态数据或本机更新记录，随渲染读取；依赖用经纬度原语稳定地图引用
  const savedPosition = engineering ? engineeringPosition(engineering) : null
  const savedLng = savedPosition?.lng
  const savedLat = savedPosition?.lat
  const mapPoints = useMemo<MapPoint[]>(() => (
    engineering && savedLng != null && savedLat != null
      ? [{ id: engineering.id, name: engineering.name, type: engineering.type, lng: savedLng, lat: savedLat }]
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

  const documents = byField(DB_DATA.tender_data, 'tender_id', engineering.tender_id).filter((row) => row.is_deleted !== 1)
  const attachments = byField(DB_DATA.file_attachment, 'business_id', engineering.id)
    .filter((row) => row.business_type === 'project_type_icon')

  const resourceGroups = [
    { label: '关联资料', rows: documents as ResourceRow[] },
    { label: '工程图标', rows: attachments as ResourceRow[] },
  ]
  const resourceTotal = resourceGroups.reduce((sum, group) => sum + group.rows.length, 0)

  async function handleUploadPosition() {
    setPositionState((state) => ({ ...state, id: engineeringId, locating: true, message: '' }))
    try {
      const position = currentPosition ?? await getCurrentPosition()
      saveEngineeringPosition(activeEngineering, position)
      setPositionState((state) => ({
        ...state, id: engineeringId, position, locating: false, message: '当前位置已上传，并同步到首页地图',
      }))
    } catch (error) {
      setPositionState((state) => ({
        ...state,
        id: engineeringId,
        locating: false,
        message: `获取当前位置失败：${error instanceof Error ? error.message : '请稍后重试'}`,
      }))
    }
  }

  function renderRows(rows: ResourceRow[]) {
    if (rows.length === 0) return <EmptyState title="暂无数据" compact icon="notice" />
    return (
      <ul className="eng-resource-list">
        {rows.map((row) => {
          const rawTitle = row.title ?? row.file_name ?? '未命名'
          // hash 文件名截短，避免一长串字符破坏视觉
          const baseName = rawTitle.replace(/\.[^.]+$/, '')
          const title = /^[0-9a-f]{16,}$/i.test(baseName) ? `${baseName.slice(0, 8)}…${rawTitle.match(/\.[^.]+$/)?.[0] ?? ''}` : rawTitle
          const meta = row.file_size != null
            ? `${(row.file_size / 1024 / 1024).toFixed(2)} MB · ${row.content_type ?? '附件'}`
            : `${row.type ?? '未分类'} · ${row.remark ?? ''}`.trim()
          return (
            <li key={row.id} className="eng-resource-list__item">
              <span className="eng-resource-list__icon"><QuickIcon name="notice" /></span>
              <span className="eng-resource-list__text"><strong>{title}</strong><small>{meta}</small></span>
              <span className="eng-resource-list__arrow" aria-hidden="true">→</span>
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
              showNearbyStar={false}
              compact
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
              <button
                type="button"
                className="eng-position__upload"
                onClick={handleUploadPosition}
                disabled={locating}
              >
                {locating ? '正在获取位置…' : '更新上传当前位置'}
              </button>
            </div>
            {positionMessage && <p className="eng-position__message" role="status">{positionMessage}</p>}
          </section>
          <EngineeringPhotos engineering={activeEngineering} />
        </div>
      ),
    },
    { id: 'progress', label: '施工进度', content: <EngineeringProgress engineeringId={engineering.id} /> },
    {
      id: 'flow',
      label: '审批流程',
      content: <ProgressFlow current={MOCK_FLOW_STAGE_INDEX} />,
    },
    {
      id: 'resources',
      label: '资料',
      badge: resourceTotal,
      content: (
        <div className="eng-resources">
          {resourceGroups.map((group) => (
            <section key={group.label}>
              <h3>{group.label}<span className="tabular">{group.rows.length}</span></h3>
              {renderRows(group.rows)}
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
    </main>
  )
}
