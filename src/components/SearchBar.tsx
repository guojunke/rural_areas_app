import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import QuickIcon from './QuickIcon'
import { highlightParts, searchAll, type SearchItem } from '../services/search'
import './SearchBar.css'

type SearchBarProps = {
  className?: string
  onNavigate?: () => void
}

/** 首页 header 搜索框：防抖检索 + 下拉分组结果 + 键盘操作 */
export default function SearchBar({ className = '', onNavigate }: SearchBarProps) {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), 250)
    return () => window.clearTimeout(timer)
  }, [value])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  const results = useMemo(() => searchAll(debounced), [debounced])
  const flatItems: SearchItem[] = useMemo(() => results.flatMap((group) => group.items), [results])
  const hasQuery = debounced.trim().length > 0

  function goTo(item: SearchItem) {
    setOpen(false)
    setValue('')
    setDebounced('')
    onNavigate?.()
    navigate(item.to)
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (activeIndex >= 0 && flatItems[activeIndex]) {
        goTo(flatItems[activeIndex])
      } else if (hasQuery) {
        setOpen(false)
        navigate(`/search?q=${encodeURIComponent(value.trim())}`)
        onNavigate?.()
      }
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!hasQuery || flatItems.length === 0) return
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((current) => (current + delta + flatItems.length) % flatItems.length)
    }
  }

  return (
    <form
      ref={rootRef}
      className={`search-bar ${className}`.trim()}
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        setOpen(false)
        if (hasQuery) navigate(`/search?q=${encodeURIComponent(value.trim())}`)
        onNavigate?.()
      }}
    >
      <label className="sr-only" htmlFor="global-search">搜索项目、桥梁、道路等信息</label>
      <input
        id="global-search"
        type="search"
        value={value}
        onChange={(event) => { setValue(event.target.value); setOpen(true); setActiveIndex(-1) }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder="搜索项目 · 道路 · 桥梁"
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hasQuery}
        aria-controls="search-suggestions"
        aria-autocomplete="list"
      />
      <button type="submit" aria-label="搜索">
        <QuickIcon name="query" />
      </button>

      {open && hasQuery && (
        <div className="search-bar__panel panel" id="search-suggestions" role="listbox" aria-label="搜索建议">
          {results.length === 0 ? (
            <p className="search-bar__empty">未找到与「{value.trim()}」相关的元素</p>
          ) : (
            <>
              <div className="search-bar__scroll">
                {results.map((group) => (
                  <div className="search-bar__group" key={group.group}>
                    <p className="search-bar__group-title">{group.label} <span>{group.items.length}</span></p>
                    <ul>
                      {group.items.map((item) => {
                        const index = flatItems.findIndex((candidate) => candidate.key === item.key)
                        return (
                          <li key={item.key} role="option" aria-selected={index === activeIndex}>
                            <Link
                              to={item.to}
                              className={`search-bar__item${index === activeIndex ? ' is-active' : ''}`}
                              onClick={() => goTo(item)}
                              onMouseEnter={() => setActiveIndex(index)}
                            >
                              <span className="search-bar__item-title">
                                {highlightParts(item.title, debounced).map((part, i) => (
                                  <span key={i} className={part.hit ? 'is-hit' : undefined}>{part.text}</span>
                                ))}
                              </span>
                              <span className="search-bar__item-sub">{item.subtitle}</span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
              <Link className="search-bar__all" to={`/search?q=${encodeURIComponent(value.trim())}`} onClick={() => setOpen(false)}>
                查看全部搜索结果 →
              </Link>
            </>
          )}
        </div>
      )}
    </form>
  )
}
