import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'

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

/**
 * pdfjs-dist 6 运行时要使用一批较新的浏览器 API（Promise.withResolvers、Promise.try、
 * URL.parse、Math.sumPrecise、Uint8Array.fromBase64/toBase64、Iterator helpers 等），
 * 旧版 Android WebView 缺失它们：模块求值阶段的 `Iterator.prototype.join` 直接抛
 * ReferenceError；legacy 构建已内置大部分 core-js 垫片，但漏了 Promise.withResolvers，
 * 点击查看 PDF 时 getDocument 同步抛错并崩掉整条路由。
 * HTML 里的垫片只覆盖主线程，worker 有独立全局作用域，构建时把同一垫片前置到 worker 产物里。
 */
const PDF_WORKER_POLYFILL = `(function(root){
if(typeof root.Iterator==='undefined')root.Iterator=function Iterator(){};
if(typeof root.Promise.withResolvers!=='function')root.Promise.withResolvers=function(){var resolve,reject;var promise=new this(function(res,rej){resolve=res;reject=rej;});return{promise:promise,resolve:resolve,reject:reject};};
})(typeof self!=='undefined'?self:this);\n`

function pdfWorkerIteratorPolyfill(): Plugin {
  return {
    name: 'pdf-worker-iterator-polyfill',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        // 线上 nginx 默认不认 .mjs 的 JS MIME，构建时会把 worker 改名为 .js，这里两种都要认。
        if (!/pdf\.worker.*\.(mjs|js)$/.test(file.fileName)) continue
        if (file.type === 'asset') {
          const source = typeof file.source === 'string'
            ? file.source
            : new TextDecoder().decode(file.source)
          file.source = PDF_WORKER_POLYFILL + source
        } else if (file.type === 'chunk') {
          file.code = PDF_WORKER_POLYFILL + file.code
        }
      }
    },
  }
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
  const rawBase = (env.VITE_BASE_PATH || (mode === 'production' ? '/app/' : '/')).trim()
  const base = rawBase === '/' ? '/' : `/${rawBase.replace(/^\/+|\/+$/g, '')}/`

  return {
    // 生产部署在域名子路径 /app/ 下；开发仍从根路径访问，便于本地联调。
    // 路由 basename 直接读 BASE_URL，构建产物与 dev 的基址始终一致。
    base,
    server: {
      host: '0.0.0.0',   // 或 true
      port: 5174,
      proxy: {
        '/api': { target, changeOrigin: true, configure: stripCrossOriginHeaders },
        '/file': { target, changeOrigin: true, configure: stripCrossOriginHeaders },
      },
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      pdfWorkerIteratorPolyfill(),
    ],
    build: {
      rollupOptions: {
        output: {
          // 部分 nginx 的 mime.types 没有 .mjs，会按 application/octet-stream 返回，
          // 导致 pdfjs 的 module worker 被浏览器拒绝（本地 vite dev 正常，线上失效）。
          // pdfjs worker 是自包含 bundle（无 import/export），输出成 .js 即可，MIME 为 application/javascript。
          assetFileNames: (assetInfo) => {
            if (/pdf\.worker.*\.mjs$/.test(assetInfo.name ?? '')) {
              return 'assets/pdf.worker.min-[hash].js'
            }
            return 'assets/[name]-[hash][extname]'
          },
        },
      },
    },
  }
})
