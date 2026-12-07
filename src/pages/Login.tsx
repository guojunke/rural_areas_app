import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import ContourBanner from '../components/ContourBanner'
import { useAuth } from '../context/auth-context'
import { ApiError } from '../services/apiClient'
// 登录成功后固定跳首页：原 redirect 回跳链路暂时注释，恢复时连同此处及下方注释一并打开
// import { useSearchParams } from 'react-router-dom'
// import { safeRedirect } from '../router/paths'
import './Login.css'

type FormState = {
  username: string
  password: string
  remember: boolean
}

type FormErrors = {
  username?: string
  password?: string
}

export default function Login() {
  const navigate = useNavigate()
  // 登录成功后固定跳首页，不再读取 URL 中的 redirect 参数
  // const [searchParams] = useSearchParams()
  // const redirect = searchParams.get('redirect')
  const { user, login, loginDemo } = useAuth()
  const [form, setForm] = useState<FormState>({ username: '', password: '', remember: true })
  const [errors, setErrors] = useState<FormErrors>({})
  const [showPassword, setShowPassword] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading'>('idle')
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState<'info' | 'error'>('info')
  const [networkError, setNetworkError] = useState(false)

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    if (key in errors) {
      setErrors((current) => ({ ...current, [key]: undefined }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    setNetworkError(false)

    const nextErrors: FormErrors = {}
    if (!form.username.trim()) nextErrors.username = '请输入账号'
    if (!form.password) nextErrors.password = '请输入密码'
    else if (form.password.length < 6) nextErrors.password = '密码至少 6 位'

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setStatus('loading')
    try {
      await login(form.username, form.password, form.remember)
      // 固定跳转首页；原逻辑：navigate(safeRedirect(redirect), { replace: true })
      navigate('/', { replace: true })
    } catch (error) {
      setStatus('idle')
      const apiError = error instanceof ApiError ? error : null
      setNotice(apiError?.message ?? (error instanceof Error ? error.message : '登录失败，请稍后重试'))
      setNoticeTone('error')
      // 开发环境后端未启动时，提供本机演示登录，避免整站无法预览
      setNetworkError(Boolean(import.meta.env.DEV && apiError?.code === 'NETWORK'))
    }
  }

  function handleDemoLogin() {
    loginDemo(form.username, form.remember)
    // 固定跳转首页；原逻辑：navigate(safeRedirect(redirect), { replace: true })
    navigate('/', { replace: true })
  }

  // 已登录用户访问登录页也固定回首页；原逻辑：<Navigate to={safeRedirect(redirect)} replace />
  if (user) return <Navigate to="/" replace />

  const isBusy = status === 'loading'

  return (
    <div className="login-page">
      <div className="login-grid">
        <section className="login-showcase" aria-label="平台介绍">
          <ContourBanner className="login-showcase__banner">
            <div className="login-showcase__copy">
              <p className="eyebrow">BIYANG · PROJECT HUB</p>
              <h1 className="login-showcase__title">让项目流转，<br />始终清晰可见</h1>
              <p className="login-showcase__desc">统一的项目信息入口，连接公告、标段与政策规范。</p>
              <ul className="login-showcase__meta">
                <li><span>01</span> 项目信息全景呈现</li>
                <li><span>02</span> 标段进度实时可查</li>
                <li><span>03</span> 政策规范一站获取</li>
              </ul>
            </div>
          </ContourBanner>
        </section>

        <main className="login-panel">
          <div className="login-panel__top">
            <span className="login-panel__hint">请使用平台账号登录</span>
          </div>

          <div className="login-card reveal">
            <form onSubmit={handleSubmit} noValidate aria-label="账号登录">
              <div className="field">
                <label className="field__label" htmlFor="login-username">账号</label>
                <input
                  id="login-username"
                  className="field__control"
                  type="text"
                  autoComplete="username"
                  placeholder="请输入手机号 / 账号"
                  value={form.username}
                  onChange={(event) => updateField('username', event.target.value)}
                  aria-invalid={Boolean(errors.username)}
                  aria-describedby={errors.username ? 'login-username-error' : undefined}
                  disabled={isBusy}
                />
                {errors.username ? (
                  <span className="field__error" id="login-username-error" role="alert">{errors.username}</span>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="login-password">密码</label>
                <div className="password-wrap">
                  <input
                    id="login-password"
                    className="field__control"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    value={form.password}
                    onChange={(event) => updateField('password', event.target.value)}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'login-password-error' : undefined}
                    disabled={isBusy}
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    disabled={isBusy}
                  >
                    {showPassword ? '隐藏' : '显示'}
                  </button>
                </div>
                {errors.password ? (
                  <span className="field__error" id="login-password-error" role="alert">{errors.password}</span>
                ) : null}
              </div>

              <div className="checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={form.remember}
                    onChange={(event) => updateField('remember', event.target.checked)}
                    disabled={isBusy}
                  />
                  记住登录状态
                </label>
                <button
                  className="text-link"
                  type="button"
                  onClick={() => { setNotice('如需重置密码，请联系平台管理员。'); setNoticeTone('info') }}
                  disabled={isBusy}
                >
                  忘记密码？
                </button>
              </div>

              <button className="btn btn--primary login-submit" type="submit" disabled={isBusy}>
                {isBusy ? '正在登录…' : '登录'}
              </button>

              {notice ? (
                <p className={`login-status login-status--${noticeTone}`} role={noticeTone === 'error' ? 'alert' : 'status'}>
                  {notice}
                </p>
              ) : null}

              {networkError && import.meta.env.DEV ? (
                <div className="login-demo">
                  <p className="login-demo__hint">后端服务未启动，仅开发环境可使用演示账号进入（不校验密码、不连接后端）。</p>
                  <button className="btn btn--ghost" type="button" onClick={handleDemoLogin}>
                    使用演示账号进入
                  </button>
                </div>
              ) : null}
            </form>

            <p className="login-card__footnote">首次使用？请联系平台管理员开通账号。</p>
          </div>
        </main>
      </div>
    </div>
  )
}
