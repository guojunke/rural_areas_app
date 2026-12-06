import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'

/**
 * 浏览器即使是同源相对请求也会带 Origin: http://localhost:5173；代理转发后，
 * 后端 CORS 白名单不含 localhost，会返回 403 Invalid CORS request（线上 8082 实测）。
 * 转发前剥离 Origin/Referer，让后端按同源请求处理。生产同源反代（8081）不走这里。
 */
function stripCrossOriginHeaders(proxy: Parameters<NonNullable<ProxyOptions['configure']>>[0]): void {
  proxy.on('proxyReq', (proxyReq) => {
    proxyReq.removeHeader('origin')
    proxyReq.removeHeader('referer')
  })
}

// 后端 rural_areas：server.port=8080、context-path=/，业务接口统一 /api 前缀，
// 附件下载为 /file/download（免鉴权）。开发环境把这两个前缀代理到后端，
// 前端用同源相对路径请求，不需要在浏览器里写死后端 IP。
//
// 线上网关 http://8.153.180.201:8082 由 nginx 把 /api、/file 反代到 Spring Boot；
// 前端静态站 http://8.153.180.201:8081 已做同源反代，生产构建无需填 VITE_API_BASE_URL。
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const rawTarget = (env.API_PROXY_TARGET || 'http://127.0.0.1:8080').trim().replace(/\/+$/, '')
  // 允许直接粘贴接口根地址（例如 http://8.153.180.201:8082/api）。
  // /api、/file 由下面的 proxy 前缀拼接，目标必须是服务根，否则会变成 /api/api/user/login。
  const target = rawTarget.replace(/\/api$/, '').replace(/\/+$/, '')

  return {
    server: {
      host: '0.0.0.0',   // 或 true
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true, configure: stripCrossOriginHeaders },
        '/file': { target, changeOrigin: true, configure: stripCrossOriginHeaders },
      },
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] })
    ],
  }
})
