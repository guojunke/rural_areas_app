# 泌阳前端项目长期记忆

> 反馈当线索，整体成体系优化并给实测/截图依据；勿回退条目=实测踩坑结论。

## 部署 / 接口
- 后端 8080（`/api`、`/file/download`），线上网关 8082，静态 8081；入口 `https://bynync.top/app`。生产 `VITE_API_BASE_URL` 留空、`base:'/app/'`（dev `'/'`），router basename 去尾斜杠。dev 代理读 `.env.local` `API_PROXY_TARGET`（不带 `/api`），`vite.config.ts` 去 `Origin`/`Referer` 勿删。发布 `./deploy.sh`。
- 信封 `errorCode`（"0"/"401"），头 `token`；登录态 `biyang.auth.session.v1`，401 清态跳登录；真实账号需 `/api/user/create`。
- 线上 ≠ 本地文档：角色 `{1:超管,2:业主,3:施工单位,4:监理}`；`listVideoData.type`=「是/否」；`dimension`=经度、`longitude`=纬度；权威=8082 chunk+实测。

## 数据 / 页面
- `DB_DATA`→`catalogStore.ts`；`catalogApi.ts` 映 snake_case；`CatalogProvider` 登录后加载，内页 `key={version}` 重挂载，**首页禁止**（防闪烁，Fragment+各自订阅），首屏 `LoadingVeil`。目录失败回落 mock。
- 进度接口空 type：MyBatis-Plus `.eq(cond,…)` value 先求值致 `type.trim()` NPE（已归一 `normalizedType`），首页进度为空先测它。
- 图片零缓存：整树 `environmentImageList`/`drawingImageList`→`file_attachment`；`roadIconList`→`project_type_position_icon` 不混用。上传 `uploadImages`、`deleteImage`（不返文件名→`requestCatalogRefresh()`）。详情更新 `POST /api/projectType/update` 全量 JSON（`null` 不更新、清空用 `''`），图片不走此接口。
- 工程详情「资料」页签：工程图片=缩略图网格 `EngineeringResourceImages` + 点击 `MediaLightbox` 全屏查看，预览态局部持有（切页签自动关闭）；只收 `content_type` 为 `image/*` 的 `project_type_icon` 附件，`stored_path` 经 `assetUrl` 直接使用；`MediaItem.fileName` 必须显式传 `file_name`，否则 `/file/download?fileName=` 下载名被兜底成 `image-时间戳.jpg`。勿退回静态文字列表 `renderRows`（无法查看）。
- `LocationMap`：`.location-map__canvas` 不可被 React 渲染子节点（提示/按钮为兄弟层）；异步回调校验 `mapRef.current===map`。
- 知识库 `policyDocument/*`，`knowledgeApi.ts` 唯一入口；附件免鉴权 inline，下载 Blob+`a[download]`，写后 `requestKnowledgeRefresh()`；模块级读取须传 `useKnowledgeVersion()`。`/knowledge`→`/policies`、`/standards`→`/documents/:id`；主名 `realName`；删除仅 `roleId===1` 非 demo；触底 scroll+哨兵（禁 IntersectionObserver）。查看器 PDF pdfjs canvas、图片 `MediaLightbox`、其他占位+`is-placeholder`。
- 监理通知单 `supervisorNotices.ts`、`Notices.tsx`、`NoticeDetail.tsx`，`/api/supervisorNotice/*`（线上未部署）。
- 节点报验 `nodeApprovalFlow.ts` + `NodeApprovalFlow.tsx`；审批详情页 `ApprovalDetail.tsx` 流程按 `submitTime` 倒序、`current=entries[0]`，「重新上报」必须弹窗空白草稿 + 新传图片（`validate/prepareNodeApprovalImages` → `resubmitNodeApproval`），**勿回填旧文案/旧图片或直连接口**；弹窗沿用 `.approvals__*`。

## 移动端 / WebView / 登录页（勿回退）
- 定位精度（2026-12-22，勿回退）：WGS84→GCJ02 本地 `src/services/coord.ts`；高德 H5 定位必传 `convert:false`（在线 convert 失败会静默返 WGS-84，偏约 600m）、`noIpLocate:3`、`panToLocation:false`、`showCircle:false`；`LocationMap` 勿 `map.addControl(Geolocation)`（挂控件后手动 `getCurrentPosition` 不回调且会自行平移地图），统一走 `services/amap.ts` 的 `requestAMapLocation`/`requestNativeLocation`；`TRUSTED_ACCURACY_M=300`，IP 级/超阈值不移动地图，手动点击出 `.location-map__notice`，保存坐标直接报错。安卓 `NativeLocation.kt`：仅 GPS/fused 新鲜 fix 可快速结算，缓存/旧 fix 只作 12s 超时兜底，网络定位需等宽限且按已是 GCJ-02 不再二次转换；验证 `/tmp/biyang-location-verify.mjs`。
- 安卓壳 `~/AndroidStudioProjects/biyangapp`（非 `rural_areas_app`）；JDK17 编译需临时删 `gradle/gradle-daemon-jvm.properties` 的 `toolchainVersion=25` 并验后还原。
- `Iterator is not defined` / 点 PDF 查看后「页面暂时打不开」=旧 Android WebView 缺 pdfjs6 依赖的新 API：`Iterator`、`Promise.withResolvers`（`getDocument` 在 effect 里同步抛错 → 路由错误边界）、`Promise.try`、`URL.parse`、`Math.sumPrecise`、`Uint8Array.fromBase64/toBase64`、Iterator helpers。`DocumentViewer.tsx` **必须** import `pdfjs-dist/legacy/build/pdf.mjs` + worker `legacy/build/pdf.worker.min.mjs`（自带宽 core-js 垫片），legacy 漏的 `Promise.withResolvers` 由 `index.html` IIFE + `vite.config.ts` `pdfWorkerIteratorPolyfill()`（`enforce:'post'`）两处垫片补齐；worker 产物必须 `.js`。`getDocument` 仍包 try/catch 就地把错误显示在预览区，勿让异常冒泡到路由。验证 `/tmp/biyang-pdf-verify.mjs`（CDP 删新 API 模拟旧 WebView + 桩知识库/PDF，OLD_ENV=1/0 均 5/5）。
- 不用 `dvh`；视口高度用 `var(--app-vh,100vh)`（index.html 实测写入，Android WebView 缩放时 `100vh` 会缩成页头高，`.list-page--viewport` 被裁空）；`html` 加 `-webkit-text-size-adjust:100%`；viewport 不加 `height=device-height`/`user-scalable=no`；壳 `setTextZoom(100)`、勿 `setInitialScale`；路由 `errorElement`→`RouteError.tsx`。
- 安卓壳 WebView 外链（2026-12-18）：工程详情「导航」=`https://uri.amap.com/navigation?to=lng,lat,name`；壳 `shouldOverrideUrlLoading` 勿只 `return true`，须 `openExternalLink()` 优先 `amapuri://route/plan/` 拉高德、未装降级系统浏览器；`setSupportMultipleWindows(false)` 保 `target="_blank"` 回来走该回调。
- 刷新：无 H5 按钮；`nativeBridge.ts` `refreshPage()` 优先 `BiyangBridge.refresh` 否则 reload；`exposeRefreshToNative()` 挂 `window.BiyangApp.refresh()`。壳桥名 `BiyangBridge`，JavaBridge 线程 `webView.post` 回主线程；`rules.keep` 保留 `@JavascriptInterface`。
- 登录页视觉（2026-12-17 重构，勿回退「米色底+小橙条」）：双栏左侧主题色横幅满列（`.login-showcase` flex+banner flex:1），手机单栏顶部横幅 `clamp(220px,36%*--app-vh,330px)`+白板 `margin-top:-18px` 叠接；≤350px 紧凑；≤700/520 仍显 desc（251×500 横幅 160），仅 ≤440 与横屏矮视口隐 desc/meta；横屏矮视口 `min-width:640px` 双栏；`.login-showcase__copy` 勿写 `30ch`。
- 登录页高度断点（2026-12-18，勿回退 CSS vh/@media max-height）：部分安卓 WebView 把 vh/`max-height` 算小 → 横幅压扁+白板居中大片空白。`index.html` 按 JS 实测可用高度打 `html[data-app-h700/h520/h440/tall600]`；`Login.css` 数值 `vh` 全用 `calc(var(--app-vh)*比例)`，高度媒体查询改成 `:where(html[data-app-*])` 前缀（`max-width:720/350` 仍用 @media 包住；`:where` 保持优先级），横屏用 `@media (orientation:landscape) and (min-width:640px)` + h520 前缀。验证 `/tmp/biyang-login-visible-verify.mjs` 74/74、`biyang-login-vh-mismatch-verify.mjs` 15/15。
- 主题配色集中在 `src/styles/themes.css`（`:root`/`data-theme="sky"` 默认天空蓝环保色系，`data-theme="warm"` 旧暖橙备用，顶部注释即变量契约）；新增主题=复制主题块并在 `src/theme.ts` 的 `THEMES` 登记，支持 `?theme=` 预览；组件只引用 `--color-*`/`--rgb-*`/`--banner-*`/`--gradient-accent*`/`--color-scrim*` 等变量，勿写死色值（`--color-surface-warm` 已全量改名 `--color-surface-tint`）。
- 适配：任何断点不得隐藏 `.login-showcase`、`__eyebrow`、`__hint`、`__footnote`（WebView 误报 landscape，横屏规则必须 `min-width:640px`）；固定 `remember=true`。验证 `/tmp/biyang-login-*-verify.mjs`、`biyang-viewport-verify.mjs`，断言勿写死旧 hash/尺寸。
- 顶部安全区（2026-12-18）：`index.html` 探测 WebView 是否画到状态栏下写入 `--app-safe-top`（转移顺序：`BiyangBridge.getSafeAreaTop()` → `env(safe-area-inset-top)` 探针（viewport 加 `viewport-fit=cover`）→ 老 Android WebView 满屏兜底 24px），`--app-vh` 同步扣除；`body` padding-top + `#root::before` 顶部垫层（z30，低于弹层）+ 首页/内页粘性头 `top` 引用该变量。普通浏览器为 0；验证 `/tmp/biyang-safe-area-verify.mjs`。
