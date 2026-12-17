/**
 * 主题注册与切换。
 * 色值配置全部在 src/styles/themes.css，这里只负责把主题名写到 <html data-theme>。
 * 新增主题：在 themes.css 加一个 [data-theme="xxx"] 块，并把 'xxx' 加进 THEMES。
 */
export const THEMES = ['sky', 'warm'] as const
export type ThemeName = (typeof THEMES)[number]

export const DEFAULT_THEME: ThemeName = 'sky'

const STORAGE_KEY = 'biyang.theme'

function isThemeName(value: string | null): value is ThemeName {
  return value !== null && (THEMES as readonly string[]).includes(value)
}

/** 解析优先级：URL ?theme= 预览 > 本地记住的主题 > 默认主题 */
export function resolveTheme(): ThemeName {
  const fromQuery = new URLSearchParams(window.location.search).get('theme')
  if (isThemeName(fromQuery)) return fromQuery

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (isThemeName(stored)) return stored
  } catch {
    // 隐私模式或 WebView 禁用 localStorage 时忽略，回落到默认主题
  }

  return DEFAULT_THEME
}

/** 启动时调用：把解析出的主题名写到 <html data-theme>，与 themes.css 对应 */
export function applyTheme(): ThemeName {
  const name = resolveTheme()
  document.documentElement.dataset.theme = name
  return name
}

/** 运行时切换主题并记住选择（供后续做主题设置入口时调用） */
export function setTheme(name: ThemeName): void {
  document.documentElement.dataset.theme = name
  try {
    window.localStorage.setItem(STORAGE_KEY, name)
  } catch {
    // 忽略写入失败，本次会话内仍生效
  }
}
