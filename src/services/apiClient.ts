/**
 * 后端统一请求层，契约见 rural_areas/docs/api-contract.md：
 * - 响应信封 { errorCode: "0" 成功 | "1" 业务失败 | "401" 未登录 | "500" 异常, message, success, data }
 * - 鉴权请求头 token: <jwt>（后端同时接受 Authorization: Bearer <jwt>）
 * - 免鉴权路径 /api/user/login、/file/download
 */
import { readToken } from './session'

export type ApiEnvelope<T> = {
  errorCode: string
  message: string
  success: boolean
  data: T
}

/** 登录状态失效事件：AuthProvider 收到后清空登录态，由路由守卫送回登录页 */
export const UNAUTHORIZED_EVENT = 'biyang:unauthorized'

/** 留空时用同源相对路径，开发由 Vite 代理、生产由 nginx 反代转发到后端 */
const RAW_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '')
// 允许直接填接口根地址；内部请求路径已带 /api 前缀，避免拼成 /api/api/user/login
export const API_BASE = RAW_BASE.replace(/\/api$/, '').replace(/\/+$/, '')
const ENV_TOKEN = (import.meta.env.VITE_API_TOKEN ?? '').trim()
const MANUAL_TOKEN_KEY = 'biyang.api.token'

export class ApiError extends Error {
  readonly code: string

  constructor(message: string, code = '1') {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

/** 拼接接口地址；VITE_API_BASE_URL 为空时返回同源相对路径 */
export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
}

/** 附件下载地址（免鉴权），绝对化后可直接作为图片 src，避免 assetUrl 二次拼接 */
export function apiFileUrl(fileName: string): string {
  const path = apiUrl(`/file/download?fileName=${encodeURIComponent(fileName)}`)
  return new URL(path, window.location.href).href
}

/** 登录态 JWT 优先，其次构建时注入 / 手工填入的调试 token */
export function apiToken(): string {
  const sessionToken = readToken()
  if (sessionToken) return sessionToken
  if (ENV_TOKEN) return ENV_TOKEN
  try {
    return window.localStorage.getItem(MANUAL_TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export type ApiRequestOptions = {
  /** 登录接口等免鉴权请求：不因 401 触发全局跳转 */
  anonymous?: boolean
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers(init.headers)
  const token = apiToken()
  if (token) headers.set('token', token)
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(apiUrl(path), { ...init, headers })
  } catch {
    throw new ApiError('无法连接后端服务，请确认服务已启动或代理地址配置正确', 'NETWORK')
  }

  if (!response.ok) {
    if (response.status === 401 && !options.anonymous) notifyUnauthorized()
    // 开发代理 / 网关在后端未启动或不可达时返回 5xx，与网络异常同等处理
    if (response.status >= 500) {
      throw new ApiError('无法连接后端服务，请确认服务已启动或代理地址配置正确', 'NETWORK')
    }
    throw new ApiError(`请求失败（HTTP ${response.status}）`, 'HTTP')
  }

  let envelope: ApiEnvelope<T>
  try {
    envelope = await response.json() as ApiEnvelope<T>
  } catch {
    throw new ApiError('后端返回格式异常', 'PARSE')
  }

  if (envelope?.errorCode === '401') {
    if (!options.anonymous) notifyUnauthorized()
    throw new ApiError(envelope.message || '登录状态已失效，请重新登录', '401')
  }
  if (envelope?.errorCode !== '0') {
    throw new ApiError(envelope?.message || '请求失败，请稍后重试', envelope?.errorCode || '1')
  }
  return envelope.data
}

function notifyUnauthorized(): void {
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
}

export function apiPost<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
  return apiRequest<T>(
    path,
    { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) },
    options,
  )
}

export function apiGet<T>(
  path: string,
  params?: Record<string, string | number | null | undefined>,
  options?: ApiRequestOptions,
): Promise<T> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value != null && value !== '') query.set(key, String(value))
  }
  const suffix = query.toString()
  return apiRequest<T>(suffix ? `${path}?${suffix}` : path, { method: 'GET' }, options)
}

/** multipart 上传：不设置 Content-Type，让浏览器自动带 boundary */
export function apiUpload<T>(path: string, form: FormData): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', body: form })
}
