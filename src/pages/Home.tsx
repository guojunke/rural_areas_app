import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import LocationMap from '../components/LocationMap'
import QuickIcon from '../components/QuickIcon'
import SearchBar from '../components/SearchBar'
import MediaCarousel from '../components/MediaCarousel'
import ProgressBars from '../components/ProgressBars'
import { SECTION_MODE, SECTION_TARGET_TENDER_ID } from '../constant/business'
import './Home.css'

// 四个信息入口：标段入口按模式切换（总览 / 指定标段详情）
const infoEntries = [
  { key: 'project', label: '项目信息', icon: 'project', to: '/projects' },
  {
    key: 'section',
    label: '标段情况',
    icon: 'section',
    to: SECTION_MODE === 'single' ? `/tenders/${SECTION_TARGET_TENDER_ID}` : '/tenders',
  },
  { key: 'policy', label: '政策文件', icon: 'policy', to: '/policies' },
  { key: 'standard', label: '规范文件', icon: 'standard', to: '/standards' },
]

export default function Home() {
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
            <Link to="/login" className="btn btn--ghost home-login" aria-label="登录">
              <QuickIcon name="user" />
              <span className="home-login__text">登录</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="shell home-main">
        <section
          id="updates"
          className="home-carousel reveal"
          aria-roledescription="轮播"
          aria-label="最新施工进度媒体"
        >
          <MediaCarousel />
        </section>

        <section className="home-section reveal" aria-labelledby="quick-title">
          <div className="home-section__head">
            <h2 id="quick-title" className="section-title">常用服务</h2>
            <span className="home-section__hint">常用信息直达</span>
          </div>
          <div className="info-panel">
            <div className="info-entries">
              {infoEntries.map((entry) => (
                <Link key={entry.key} to={entry.to} className="info-entry" aria-label={entry.label}>
                  <span className="info-entry__icon"><QuickIcon name={entry.icon} /></span>
                  <span className="info-entry__label">{entry.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="progress" className="home-section reveal" aria-labelledby="progress-title">
          <div className="home-section__head">
            <h2 id="progress-title" className="section-title">整体进度</h2>
            <span className="home-section__hint">全部工程类型</span>
          </div>
          <ProgressBars />
        </section>

        <section id="map" className="home-section reveal" aria-labelledby="map-title">
          <div className="home-section__head">
            <h2 id="map-title" className="section-title">位置服务</h2>
            <span className="home-section__hint">工程点位分布</span>
          </div>
          <LocationMap />
        </section>
      </main>
    </>
  )
}
