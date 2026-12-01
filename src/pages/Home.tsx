import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Link } from 'react-router-dom'
import ContourBanner from '../components/ContourBanner'
import LocationMap from '../components/LocationMap'
import QuickIcon from '../components/QuickIcon'
import './Home.css'

// 四个信息入口；后续接入路由时在这里补 to 即可
const infoEntries = [
  { key: 'project', label: '项目信息', icon: 'project' },
  { key: 'section', label: '标段情况', icon: 'section' },
  { key: 'policy', label: '政策文件', icon: 'policy' },
  { key: 'standard', label: '规范文件', icon: 'standard' },
]

const slides = [
  {
    eyebrow: '全县项目总览',
    title: '重点工程，进展清晰可见',
    desc: '道路、桥梁等项目统一呈现，进度与位置一屏掌握。',
  },
  {
    eyebrow: '道路建设',
    title: '路网提质，连接城乡脉络',
    desc: '在建道路节点实时更新，施工状态同步查看。',
  },
  {
    eyebrow: '桥梁工程',
    title: '桥梁更新，守住通行安全',
    desc: '桥梁加固与检测项目分类展示，关键节点随时可查。',
  },
]

type Project = {
  id: string
  name: string
  progress: number
}

// 整体进度只展示桥、路及一个同类工程；如需扩展，在此追加即可
const projects: Project[] = [
  { id: 'bridge', name: '桥梁工程', progress: 68 },
  { id: 'road', name: '道路工程', progress: 82 },
  { id: 'other', name: '综合管网工程', progress: 45 },
]

export default function Home() {
  const [activeSlide, setActiveSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [query, setQuery] = useState('')
  const [dragOffset, setDragOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dragState = useRef<{ x: number; y: number; id: number; active: boolean } | null>(null)
  const suppressClick = useRef(false)
  const viewportWidth = useRef(1)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (event: MediaQueryListEvent) => setReduceMotion(event.matches)
    motion.addEventListener('change', onChange)
    return () => motion.removeEventListener('change', onChange)
  }, [])

  // 触屏设备标记 is-touch：阻止 :hover 在点击后粘成选中态
  useEffect(() => {
    function markTouch(event: PointerEvent) {
      if (event.pointerType !== 'mouse') {
        document.documentElement.classList.add('is-touch')
        window.removeEventListener('pointerdown', markTouch)
      }
    }
    window.addEventListener('pointerdown', markTouch, { passive: true })
    return () => window.removeEventListener('pointerdown', markTouch)
  }, [])

  useEffect(() => {
    if (paused || reduceMotion) return
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % slides.length)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [paused, reduceMotion, activeSlide])

  const keyword = query.trim().toLowerCase()
  const visibleProjects = keyword
    ? projects.filter((project) => project.name.toLowerCase().includes(keyword))
    : projects

  function goToSlide(direction: -1 | 1) {
    setActiveSlide((current) => (current + direction + slides.length) % slides.length)
  }

  // 鼠标拖拽 + H5 触摸滑动统一用 Pointer Events；纵向手势仍交给页面滚动
  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragState.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      active: false,
    }
    viewportWidth.current = event.currentTarget.clientWidth || 1
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = dragState.current
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.active) {
      if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return
      start.active = true
      setDragging(true)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    // 边缘拖拽加阻尼，避免拖出大块空白
    const atEdge =
      (activeSlide === 0 && dx > 0) ||
      (activeSlide === slides.length - 1 && dx < 0)
    setDragOffset(atEdge ? dx * 0.3 : dx)
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const start = dragState.current
    dragState.current = null
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    const wasDragging = start.active
    if (wasDragging) {
      suppressClick.current = true
      // 拖拽若未产生 click（如指针在外部释放），也要及时解除抑制
      window.setTimeout(() => { suppressClick.current = false }, 0)
    }
    setDragging(false)
    setDragOffset(0)
    const threshold = Math.min(60, viewportWidth.current * 0.12)
    if (wasDragging && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy)) {
      goToSlide(dx < 0 ? 1 : -1)
    }
  }

  function handlePointerCancel() {
    dragState.current = null
    setDragging(false)
    setDragOffset(0)
  }

  // PC 点击横幅左右半区也可切换；拖拽刚结束时抑制误触
  function handleViewportClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    goToSlide(event.clientX - rect.left < rect.width / 2 ? -1 : 1)
  }

  return (
    <>
      <header className="home-header">
        <div className="shell home-header__inner">
          <Link to="/" className="brand-mark" aria-label="泌阳项目信息服务平台首页">
            <span className="brand-mark__dot" aria-hidden="true" />
            <span className="brand-mark__full">泌阳项目信息服务平台</span>
            <span className="brand-mark__short">泌阳项目</span>
          </Link>

          <form className="home-search" role="search" onSubmit={(event) => event.preventDefault()}>
            <label className="sr-only" htmlFor="home-search">搜索项目名称</label>
            <input
              id="home-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索项目名称"
              autoComplete="off"
            />
            <button type="submit" aria-label="搜索">
              <QuickIcon name="query" />
            </button>
          </form>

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
          aria-label="主要信息"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node)) setPaused(false)
          }}
        >
          <ContourBanner className="home-carousel__banner">
            <div
              className={`home-carousel__viewport${dragging ? ' is-dragging' : ''}`}
              role="group"
              aria-label="拖动或点击切换信息"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onClick={handleViewportClick}
            >
              <div
                className="home-carousel__track"
                style={{
                  transform: `translateX(calc(-${activeSlide * 100}% + ${dragOffset}px))`,
                  transition: dragging ? 'none' : undefined,
                }}
              >
                {slides.map((item, index) => (
                  <article
                    key={item.title}
                    className={`home-carousel__slide${index === activeSlide ? ' is-active' : ''}`}
                    aria-hidden={index !== activeSlide}
                    aria-roledescription="幻灯片"
                    aria-label={`第 ${index + 1} 条，共 ${slides.length} 条`}
                  >
                    <p className="eyebrow">{item.eyebrow}</p>
                    <h1 className="home-carousel__title">{item.title}</h1>
                    <p className="home-carousel__desc">{item.desc}</p>
                  </article>
                ))}
              </div>
            </div>

            {!reduceMotion && (
              <div className="home-carousel__timer" aria-hidden="true">
                <span
                  key={activeSlide}
                  style={{ animationPlayState: paused ? 'paused' : 'running' }}
                />
              </div>
            )}

            <div className="home-carousel__controls">
              <button
                type="button"
                className="home-carousel__arrow"
                onClick={() => goToSlide(-1)}
                aria-label="上一条信息"
              >
                ←
              </button>
              <div className="home-carousel__dots" role="group" aria-label="选择信息">
                {slides.map((item, index) => (
                  <button
                    key={item.title}
                    type="button"
                    className={index === activeSlide ? 'is-active' : ''}
                    onClick={() => setActiveSlide(index)}
                    aria-label={`第 ${index + 1} 条：${item.title}`}
                    aria-current={index === activeSlide}
                  />
                ))}
              </div>
              <span className="home-carousel__count tabular" aria-hidden="true">
                {String(activeSlide + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                className="home-carousel__arrow"
                onClick={() => goToSlide(1)}
                aria-label="下一条信息"
              >
                →
              </button>
            </div>
          </ContourBanner>
        </section>

        <section className="home-section reveal" aria-labelledby="quick-title">
          <div className="home-section__head">
            <h2 id="quick-title" className="section-title">常用服务</h2>
            <span className="home-section__hint">常用信息直达</span>
          </div>
          <div className="info-panel">
            <div className="info-entries">
              {infoEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  className="info-entry"
                  aria-label={entry.label}
                >
                  <span className="info-entry__icon"><QuickIcon name={entry.icon} /></span>
                  <span className="info-entry__label">{entry.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section id="progress" className="home-section reveal" aria-labelledby="progress-title">
          <div className="home-section__head">
            <h2 id="progress-title" className="section-title">整体进度</h2>
            <span className="home-section__hint" aria-live="polite">
              {keyword ? `匹配 ${visibleProjects.length} 项` : '桥 / 路 / 管网'}
            </span>
          </div>
          <ul className="progress-list">
            {visibleProjects.length ? (
              visibleProjects.map((project) => (
                <li className="progress-item" key={project.id}>
                  <div className="progress-item__head">
                    <span className="progress-item__name">{project.name}</span>
                    <span className="progress-item__value tabular">{project.progress}%</span>
                  </div>
                  <div
                    className="progress-item__track"
                    role="progressbar"
                    aria-label={`${project.name}进度`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={project.progress}
                  >
                    <span className="progress-item__fill" style={{ width: `${project.progress}%` }} />
                  </div>
                </li>
              ))
            ) : (
              <li className="progress-empty">未找到匹配项目</li>
            )}
          </ul>
        </section>

        <section id="map" className="home-section reveal" aria-labelledby="map-title">
          <div className="home-section__head">
            <h2 id="map-title" className="section-title">位置服务</h2>
            <span className="home-section__hint">定位与地图</span>
          </div>
          <LocationMap />
        </section>
      </main>
    </>
  )
}
