import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LocationMap from '../components/LocationMap'
import QuickIcon from '../components/QuickIcon'
import SearchBar from '../components/SearchBar'
import UserEntry from '../components/UserEntry'
import MediaCarousel from '../components/MediaCarousel'
import ProgressBars from '../components/ProgressBars'
import { SECTION_MODE, SECTION_TARGET_TENDER_ID } from '../constant/business'
import { visibleHomeEntries } from '../constant/homeMenu'
import { useAuth } from '../context/auth-context'
import { useHomeData } from '../hooks/useHomeData'
import { countNodeApprovals } from '../services/nodeApprovals'
import { fetchNoticeCounts, type NoticeCounts } from '../services/supervisorNotices'
import { useCatalogVersion } from '../services/catalogStore'
import './Home.css'

type InfoEntry = {
  key: string
  label: string
  /** 窄屏四列时使用的短标签，避免长标题折行；无障碍名称仍用全称 */
  shortLabel?: string
  ariaLabel?: string
  icon: string
  to: string
  /** 待办角标的数据来源，审批与通知单共用一套渲染 */
  badgeKey?: 'approvals' | 'notices'
}

// 常用服务入口：标段入口按模式切换（总览 / 指定标段详情）；文件类入口已移至知识库
const infoEntries: InfoEntry[] = [
  { key: 'project', label: '项目信息', icon: 'project', to: '/projects' },
  {
    key: 'section',
    label: '标段情况',
    icon: 'section',
    to: SECTION_MODE === 'single' ? `/tenders/${SECTION_TARGET_TENDER_ID}` : '/tenders',
  },
  { key: 'construction-log', label: '施工日志', icon: 'construction-log', to: '/work-logs/construction' },
  { key: 'supervision-log', label: '监理日志', icon: 'supervision-log', to: '/work-logs/supervision' },
  { key: 'approval', label: '关键节点审批', shortLabel: '节点审批', ariaLabel: '监理施工关键节点审批', icon: 'approval', to: '/approvals', badgeKey: 'approvals' },
  { key: 'notice', label: '监理通知单', ariaLabel: '监理通知单', icon: 'notice-order', to: '/notices', badgeKey: 'notices' },
]

const BADGE_LABELS = { approvals: '待审批', notices: '待处理' }

const EMPTY_NOTICE_COUNTS: NoticeCounts = {
  all: 0, pending: 0, replied: 0, approved: 0, rejected: 0, todo: 0,
}

/**
 * 首屏加载遮罩：真实登录时先盖住演示数据，等接口数据一次性到位后淡出。
 * 遮罩常驻 DOM，仅切换 is-hidden，保证过渡生效且布局不跳动。
 */
function LoadingVeil({ hidden }: { hidden: boolean }) {
  return (
    <div className={`home-loading-veil${hidden ? ' is-hidden' : ''}`} aria-hidden="true">
      <span className="home-loading-veil__bar" />
    </div>
  )
}

export default function Home() {
  const { user } = useAuth()
  // 目录数据到位时只重渲染本页，不重挂载子树（地图与入场动画保持连续）
  const catalogVersion = useCatalogVersion()
  void catalogVersion
  const homeData = useHomeData()
  const [noticeCounts, setNoticeCounts] = useState<NoticeCounts>(EMPTY_NOTICE_COUNTS)
  /** 常用服务按角色过滤；规则集中在 constant/homeMenu.ts，后期调整无需改本页 */
  const entries = visibleHomeEntries(infoEntries, user)
  const badgeCounts = {
    approvals: countNodeApprovals().pending,
    notices: noticeCounts.todo,
  }

  useEffect(() => {
    let active = true
    void fetchNoticeCounts(Boolean(user?.demo)).then((value) => {
      if (active) setNoticeCounts(value)
    })
    return () => {
      active = false
    }
  }, [user?.account, user?.demo, user?.id])
  /** 对应模块接口取不到时才标注演示数据，成功时保持原有文案 */
  const progressNote = homeData.attempted && homeData.progress === null ? ' · 演示数据' : ''
  const mapNote = homeData.attempted && homeData.positions === null ? ' · 演示数据' : ''

  useEffect(() => {
    // 触屏设备标记 is-touch：阻止 :hover 在点击后粘成选中态
    function markTouch(event: PointerEvent) {
      if (event.pointerType !== 'mouse') {
        document.documentElement.classList.add('is-touch')
        window.removeEventListener('pointerdown', markTouch)
      }
    }
    window.addEventListener('pointerdown', markTouch, { passive: true })
    return () => window.removeEventListener('pointerdown', markTouch)
  }, [])

  return (
    <>
      <header className="home-header">
        <div className="shell home-header__inner">
          <Link to="/" className="brand-mark" aria-label="泌阳项目信息服务平台首页">
            <span className="brand-mark__dot" aria-hidden="true" />
            <span className="brand-mark__full">泌阳项目信息服务平台</span>
            <span className="brand-mark__short">泌阳项目</span>
          </Link>

          <SearchBar />

          <nav className="home-header__actions" aria-label="用户操作">
            <Link to="/knowledge" className="home-knowledge" aria-label="知识库" title="知识库">
              <QuickIcon name="knowledge" />
            </Link>
            <UserEntry />
          </nav>
        </div>
      </header>

      <main className="shell home-main">
        <section
          id="updates"
          className="home-carousel reveal"
          aria-roledescription="轮播"
          aria-label="现场影音轮播"
        >
          <MediaCarousel items={homeData.media} />
          <LoadingVeil hidden={!homeData.loading} />
        </section>

        <section className="home-section reveal" aria-labelledby="quick-title">
          <div className="home-section__head">
            <h2 id="quick-title" className="section-title">常用服务</h2>
            <span className="home-section__hint">常用信息直达</span>
          </div>
          <div className="info-panel">
            <div className="info-entries">
              {entries.map((entry) => (
                <Link key={entry.key} to={entry.to} className="info-entry" aria-label={entry.ariaLabel ?? entry.label}>
                  <span className="info-entry__icon">
                    <QuickIcon name={entry.icon} />
                    {entry.badgeKey && badgeCounts[entry.badgeKey] > 0 && (
                      <span className="info-entry__badge tabular" aria-label={`${badgeCounts[entry.badgeKey]} 条${BADGE_LABELS[entry.badgeKey]}`}>
                        {badgeCounts[entry.badgeKey]}
                      </span>
                    )}
                  </span>
                  <span className="info-entry__label">
                    {entry.shortLabel ? (
                      <>
                        <span className="info-entry__label-full">{entry.label}</span>
                        <span className="info-entry__label-short">{entry.shortLabel}</span>
                      </>
                    ) : entry.label}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="progress" className="home-section reveal" aria-labelledby="progress-title">
          <div className="home-section__head">
            <h2 id="progress-title" className="section-title">整体进度</h2>
            <span className="home-section__hint">全部工程类型{progressNote}</span>
          </div>
          <div className="home-section__body">
            <ProgressBars rows={homeData.progress} />
            <LoadingVeil hidden={!homeData.loading} />
          </div>
        </section>

        <section id="map" className="home-section reveal" aria-labelledby="map-title">
          <div className="home-section__head">
            <h2 id="map-title" className="section-title">位置服务</h2>
            <span className="home-section__hint">工程点位分布{mapNote}</span>
          </div>
          <LocationMap />
        </section>
      </main>
    </>
  )
}
