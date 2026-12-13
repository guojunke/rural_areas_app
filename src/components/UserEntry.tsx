import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/auth-context'
import QuickIcon from './QuickIcon'
import './UserEntry.css'

type UserEntryProps = {
  className?: string
}

/** 头部用户入口：未登录显示登录按钮，已登录显示头像与用户名 */
export default function UserEntry({ className = '' }: UserEntryProps) {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  async function clearCacheAndReload() {
    setOpen(false)
    try {
      if ('caches' in window) {
        const cacheKeys = await window.caches.keys()
        await Promise.all(cacheKeys.map((key) => window.caches.delete(key)))
      }
    } catch (error) {
      console.error('清空页面缓存失败', error)
    } finally {
      window.location.reload()
    }
  }

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const rootClass = `user-entry${user ? ' user-entry--logged' : ''} ${className}`.trim()

  if (!user) {
    return (
      <div ref={rootRef} className={rootClass}>
        <Link to="/login" className="user-entry__login" aria-label="登录">
          <span className="user-entry__avatar"><QuickIcon name="user" /></span>
          <span className="user-entry__label">登录</span>
        </Link>
      </div>
    )
  }

  const initial = Array.from(user.displayName)[0] ?? '用'

  return (
    <div ref={rootRef} className={rootClass}>
      <button
        type="button"
        className="user-entry__trigger"
        aria-label={`已登录：${user.displayName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title={user.displayName}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="user-entry__avatar user-entry__avatar--filled" aria-hidden="true">{initial}</span>
        <span className="user-entry__label">{user.displayName}</span>
      </button>
      {open && (
        <div className="user-entry__menu" role="menu">
          <p className="user-entry__menu-name">
            {user.displayName}{user.roleName ? ` · ${user.roleName}` : ''}{user.demo ? ' · 演示模式' : ''}
          </p>
          <button
            type="button"
            role="menuitem"
            onClick={clearCacheAndReload}
          >
            刷新页面
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { logout(); setOpen(false) }}
          >
            退出登录
          </button>
        </div>
      )}
    </div>
  )
}
