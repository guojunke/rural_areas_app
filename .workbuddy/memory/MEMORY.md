# 泌阳前端项目长期记忆

## 协作方式
- 不要挤牙膏式调整：一条反馈当作线索，整体评估关联问题，一次性成体系优化，并给实测数据/截图作依据。

## 联调约定（2026-12-06 起）
- 后端 rural_areas：8080、context-path `/`，业务 `/api`、附件 `/file/download`；信封 `errorCode`（"0" 成功 / "401" 未登录），鉴权头 `token`。
- 线上：API 网关 `http://8.153.180.201:8082`（nginx 反代 `/api`、`/file`）；静态站 8081 同源反代，生产 `VITE_API_BASE_URL` 留空，勿跨域直连（预检被 CORS 拒）。
- dev 代理读 `.env.local` 的 `API_PROXY_TARGET`（线上 8082 / 模板本机 8080），填服务根、不带 `/api`。
- **CORS**：后端白名单不含 localhost；`vite.config.ts` 代理已剥离 `Origin`/`Referer`，勿删。
- 登录态 `biyang.auth.session.v1`，`RequireAuth` 守卫；401 清态跳登录；真实账号需 `/api/user/create`。

## 域名 /app 子路径部署（2026-12-13，勿回退）
- 对外入口 `https://bynync.top/app`（无斜杠 301 到 `/app/`）；nginx `/app/` 反代 8081，`/api`、`/file` 在域名根路径反代 8080。生产 `VITE_API_BASE_URL` 必须留空，勿写 `/app/api`。
- `vite.config.ts` 生产 `base:'/app/'`、dev `base:'/'`；router 的 `basename` 取 `import.meta.env.BASE_URL` 去尾斜杠；`index.html` favicon 用 `%BASE_URL%`。dev 仍访问根路径，构建产物/preview 访问 `/app/`。
- `deploy.sh` 默认 SITE_URL 为域名地址，验证从服务器本机 curl（本机代理会对域名 TLS 握手误报 000），覆盖首页/深链接/favicon；发布前自动备份，回滚 `./deploy.sh --rollback`。
- 浏览器验证脚本 `/tmp/biyang-app-base-verify.mjs`、`/tmp/biyang-login-path-verify.mjs`：CDP 需 `--no-proxy-server` + `--host-resolver-rules=MAP bynync.top 8.153.180.201`。

## 线上字段契约（2026-12-06 实测，优先于本地文档）
- 线上 8082 ≠ 本地 rural_areas / docs/api-contract.md：角色 `{1:超管,2:业主,3:施工单位,4:监理}`；`listVideoData.type` 是「是否app显示」`"是"/"否"`。接接口前先实测线上字段。
- 坐标：`projectTypeList` 的 `dimension`=经度、`longitude`=纬度（PC `AMap.LngLat` 确认）；`position.ts` 旧 mock 注释写反了。
- 首页已接：轮播（仅"是"）、常用服务（`constant/homeMenu.ts`）、整体进度（`homeApi.ts` 的 `overallProgressAlgorithm()` 待替换）、位置服务（按账号缓存 `biyang.engineering.apiPositions.v1`）。演示/单模块失败回落 mock 标「· 演示数据」，避免业务 401 误踢；切账号失效。
- **查契约**：本地 rural_areas（xiexiao/0b3eca3）比线上旧（无 `uploadImages`/`deleteImage`/整树图片列表）；线上 Swagger 未开放（SPA fallback 吞）。最权威 = 8082 根 `assets/index-*.js` → 懒加载业务 chunk 里的 FormData 封装 + 线上实测。未知路径返回 `errorCode:"500"` 而非 404；`/tmp/biyang-pages-probe.mjs` 是模板。

## 全站目录数据接入（勿逐页接接口）
- `DB_DATA` → `services/catalogStore.ts`；`services/catalogApi.ts` 映射线上字段为 snake_case；`context/CatalogProvider.tsx` 真实登录后加载；**内页 `key={version}` 重挂载，首页例外**（见首屏闪烁）。新增页面读 `DB_DATA.xxx` 自动生效，progressOf/tenderProgress/searchAll/media.ts/LocationMap 零改动。
- 加载：项目区树、标段进度、定位图标、通知单/类型、标段资料、日报、影音、用户/角色；辅助单失败跳过，目录失败整体回落 mock；`PageHeader` 标「本机演示数据」/「部分数据未同步」。
- 线上坐标交换写入 DB_DATA（`position.ts` 按 `longitude`=经度）。排除项（保持 mock）：`ProgressFlow`、节点审批。政策/规范已接 `policyDocument`；施工/监理日志、监理通知单有独立模块；旧 `notice` 表只用于只读列表/全局搜索。

## 知识库（2026-12-09，勿回退）
- 契约：`GET /api/policyDocument/listPolicyDocumentData?type=政策|标段规范&pageNum=&pageSize=`（行 `{id,gmtCreate,fileName,type,fileNameList}`）、`POST /api/policyDocument/add`（multipart `files` 重复 + `fileName` + `type`）、`POST /api/policyDocument/delete` `{id}`；附件 `/file/download?fileName=` 免鉴权、`Content-Disposition: inline`。后端不限制上传类型（线上已有 xml）。
- `services/knowledgeApi.ts` 唯一入口：真实登录加载、演示/失败回落 mock、账号隔离、不缓存文件内容；下载 Blob + `a[download]`（inline 直接 `<a download>` 不可靠）；上传放开常见文档/表格/演示/图片/文本/压缩包（≤200MB，`UPLOAD_ACCEPT`/`UPLOAD_HINT`）；写操作成功后 `requestKnowledgeRefresh()` 由服务器重建，不本机回显。
- **React Compiler 坑**：模块级可变数据读取函数（`getKnowledgeDocs`/`findKnowledgeDocument`/`getAllKnowledgeDocs`）必须额外传 `useKnowledgeVersion()` 版本号破缓存。`getAllKnowledgeDocs(version)` 只用于入口计数/全局搜索，分类页用 `getKnowledgeDocs(kind, version)`。
- **页面结构（入口不要合并）**：`/knowledge` 两个卡片入口；`/policies`、`/standards` 各自列表页（`Documents.tsx` = PageHeader 大标题 + 统一面包屑 + action「上传文件」+ 搜索 + 列表）；`FileLibrary` 只管搜索 + 10 条触底列表，点击行 `navigate('/documents/:id')` **直达独立详情页**（无抽屉、无「查看详情」按钮，面包屑 首页/知识库/分类/文件名）；上传弹窗 `KnowledgeUpload.tsx`。
- **权限**：上传按钮对所有角色可见（含 roleId 4），演示账号提交给友好提示避免 401 踢出；删除只认 `roleId===1` 且非 demo（列表 `canDelete` + 详情页）——后端表/列表行**无上传人字段**、delete 不校验身份，用户选「仅超管可删」；严格「上传人可删」需后端加 `create_by` 发版。
- **触底加载**：用 `scroll` 事件 + 哨兵 `getBoundingClientRect()`，不能用 `IntersectionObserver`（哨兵首屏在 rootMargin 内时初始回调被滚动守卫挡掉且不再回调）；搜索/分类切换要 `scrollTo(0,0)` 并把 `lastLoadScrollRef` 归 0。
- **文件名**：列表主名称显示真实附件名 `fileNameList[0]`（`KnowledgeDocument.realName`），后端 `fileName` 是业务标题（`.file-lib__origin`）；搜索/全局搜索按真实名匹配。预览提示/字段值/大标题/下载按钮统一单行省略号，完整名放 `title`；下载按钮固定「↓ 下载文件」不拼文件名。`FieldGrid` 支持 `className`、`PageHeader` 支持 `titleClassName`。
- **查看器（23:10 优化，勿回退）**：`DocumentViewer.tsx` PDF 保持 `pdfjs-dist` worker 逐页 canvas（翻页/页码/缩放/新窗口/下载 + 「⤢ 全屏」）；**图片复用 `MediaLightbox`**（内嵌 contain 预览 + 点击全屏看图：双指缩放/拖拽/下载），不再用 ± 缩放；其他格式只提示下载。全屏由 `.document-preview.is-immersive` CSS fixed 实现，**同一实例不重载 PDF**，Esc/工具条退出并锁 body 滚动（612→900px）。`MediaItem.fileName` + `downloadImage(url, fileName?)` 解决 `/file/download?fileName=` 无法推断文件名。切附件 `key={attachment.url}`。pdfjs v6：`page.render` 传 `canvas`、`getDocument({url})` 传对象；canvas CSS 不能 `max-width:100%`。移动端隐藏 `.doc-viewer__fit`/`__window`。勿再引用 `.file-preview__*`。
- **详情页布局（查看优先）**：PageHeader → 附件切换 → 预览区（桌面 `min(78vh,900px)` / 移动 `74vh`，2026-12-12 起不用 dvh）→ 操作按钮 → FieldGrid；实测桌面 top 472→217、首屏可见 428→683px，移动 551→217、293→626px。预览区不要用 grid 按内容算行高（曾致 aspect-ratio 溢出、按钮盖字），用 flex 列 + 子项 `flex:none`。下载全程「下载中」+ toast。
- **不可查看格式占位（23:35 优化，勿回退）**：`DocumentViewer` 的 `other` 分支用自有 `.doc-viewer__placeholder*`（不再挂 `.document-preview__mock`），flex 列居中；长文件名 `min-width:0` + `overflow-wrap:anywhere` 换行，说明按两个 `nowrap` 分句 + `<wbr>` 语义折行（别把「查看」拆开）。`DocumentDetail` 对「不可查看 / 无附件」加 `section.is-placeholder`，把 `.document-preview__viewer`/`__mock` 的固定视口高度改为 `height:auto; min-height:0` + `padding: clamp(28px,6vh,52px)`；桌面卡片 702→265px、移动 624→305px。PDF/图片仍保持固定视口高度，回归勿误加 `is-placeholder`。
- 验证脚本（`/tmp/biyang-*.mjs`）：`knowledge-verify`(19)、`knowledge-split-verify`(17)、`knowledge-fix-verify`(14)、`knowledge-split-live`(线上7)、`viewer-verify`(16)、`viewer-live`(线上4)、`detail-route-verify`(21)、`detail-view-verify`(28)、`detail-view-live`(线上14)、`placeholder-verify`(23)。**断言勿硬编码共享环境业务数据量**；`<img>` 不走 `window.fetch` 桩，桩环境验图片要用 CDP `Fetch.enable`+`fulfillRequest` 拦 `/file/download`；PDF 逐页渲染异步，`waitFor` 要等满页数。

## 工程图片 / 地图 DOM（2026-12-06 晚，勿回退）
- 图片只认服务器、零本地缓存：整树 `environmentImageList`/`drawingImageList` → `file_attachment.project_type_icon` + `image_kind`；`getPositionIconList.roadIconList` → `project_type_position_icon`，**不得混入概览图片**。
- 上传 `POST /api/projectType/uploadImages`（`files` 重复 + `proTypeId` + `category`=environment/drawing），删除 `deleteImage({proTypeId,category,fileName})`；**勿用 `uploadPositionIcon`**（定位图标专用）。接口不返回文件名 → `requestCatalogRefresh()` 重建；提示用模块级一次性文本跨重挂载保留。`EngineeringPhotos` 不订阅 `useCatalogVersion`。
- **`LocationMap` DOM 隔离（硬约束）**：`.location-map__canvas` 必须是 React 不渲染任何子节点的独占节点，提示/按钮/兜底只能是 `.location-map` 下的兄弟绝对定位层，否则 SDK 重排 DOM 后 React 卸载抛 `NotFoundError: removeChild`。
- 验证 `/tmp/biyang-images-verify.mjs`(42)、`map-stress.mjs`、`update-verify.mjs`(29)。

## 工程详情统一更新
- 字段+位置统一 `POST /api/projectType/update`（JSON 全量 `{id,type,name,standards,quantity,contractPrice,description,tenderId,projectId,dimension,longitude}`，线上 `dimension`=经度/`longitude`=纬度）；**图片不走此接口**（被忽略）。`services/engineeringUpdate.ts` 的 `buildUpdatePayload()` 必须全量提交（`updateById` 清空漏传字段），`null` 不更新（清空用 `''`），坐标与 `catalogApi` 反向还原；成功后 `requestCatalogRefresh()`。
- `position.ts` 不再写本机坐标覆盖；`engineeringPosition()` 以整树为准，保存成功后同步首页缓存。演示/回落态禁用编辑。
- `LocationMap.locateCurrent()` 异步回调**必须先校验 `mapRef.current === map`** 并包 try/catch，`cleanup` 的 `destroy()` 同样，否则重挂载时抛 `getAllOverlays` 未定义。

## 监理通知单（2026-12-08）
- 前端 `services/supervisorNotices.ts` + `pages/Notices.tsx` + `pages/NoticeDetail.tsx`（`/notices/detail/:id`），演示表 `biyang.supervisor.notices.v2`。后端包 `com.ruralareas.supervisornotice` + `db/supervisor_notice_schema.sql`，接口 `/api/supervisorNotice/*`；角色：4 发起+审核、3 回复、2 只看 approved、1 兜底；驳回后仅原回复人可重回，意见必填。附件 `business_type=supervisor_notice_entry`。线上 8082 未部署，需 SQL + 发版。验证 `/tmp/biyang-notices-verify.mjs`(25)，CDP 必须 `--no-sandbox --disable-gpu`；断言用 `waitFor`。

## 首屏闪烁（2026-12-08，勿回退）
- **`CatalogProvider` 首页禁止 `key={version}` 重挂载**（会让 `.reveal` 重播动画、地图重建，是闪烁主因）：首页用无 key `<Fragment>`，由 `Home`/`LocationMap` 各自订阅 `useCatalogVersion()`；内页不变。
- 首页首屏常驻 `LoadingVeil`：`useHomeData.loading` 时遮罩不透明，接口全返回后延迟 100ms 淡出 320ms；演示登录不显示。
- `LocationMap` marker 按 id 增量复用，不重建地图；canvas `is-ready` 淡入、hint `is-hidden` 淡出。验证 `flicker-measure.mjs`/`flicker-regression.mjs`(5)。

## 后端进度接口空 type 陷阱
- MyBatis-Plus `.eq(condition, column, value)` 的 value 先求值：`type.trim()` 即使 condition=false 也 NPE。`ProgressServiceImpl.tenderProgress()` 已先归一 `normalizedType`，`ProgressNullTypeTest` 覆盖。前端 `fetchOverallProgress()` 故意不带 type，该 NPE 让首页进度静默变「暂无进度数据」（`Promise.allSettled` 吞 500），排查首页进度为空先实测此接口。

## 安卓 WebView 适配（2026-12-12，勿回退）
- `Unexpected Application Error! Iterator is not defined` = pdfjs-dist 6 在模块求值时访问全局 `Iterator.prototype.join`（旧 WebView 无此全局）。**两处垫片缺一不可**：`index.html` module 脚本前的 IIFE（主线程）+ `vite.config.ts` 的 `pdfWorkerIteratorPolyfill()`（构建时给 `pdf.worker.min-*.js` 前置同一垫片，worker 有独立全局；产物已从 `.mjs` 改为 `.js` 以适配 nginx MIME）。该插件必须 `enforce:'post'`，否则 worker 尚未进入 bundle。
- 安卓 WebView 字体自动放大导致首页四列宫格标签重叠：`base.css` 的 `html` 加 `-webkit-text-size-adjust:100%`；`.info-entry__label` 去掉 `white-space:nowrap`、加 `max-width:100%` + `overflow-wrap:anywhere`。
- **全站不用 dvh**：低端 WebView 会把 `100dvh` 算成很矮，日志页底部「上报日志」上移到屏幕中部、下方空白。统一 `vh`（ListPage/Login/DocumentDetail/MediaLightbox/ProgressFlow）。
- 路由级 `errorElement` 指向 `src/router/RouteError.tsx`，替换 React Router 默认英文堆栈页为中文「返回首页/重新加载」兜底；技术细节仅 DEV 控制台输出。
- 验证：`pnpm build` 通过；构建后断言 `dist/index.html` 含 `root.Iterator`、worker 首行是垫片；Node vm 模拟无原生 `Iterator` 时垫片生效。
- **viewport meta（2026-12-12）**：安卓壳内不要用 `user-scalable=no` / `maximum-scale=1.0`；部分厂商 WebView 会因此算错 layout viewport，使 `100vh` 只占屏幕一小段。用 `width=device-width, initial-scale=1.0, height=device-height`，缩放交给原生 `setSupportZoom(false)`。
- **线上 PDF 看不了（2026-12-12）**：本地 dev 正常、服务器 IP 访问失败时，先查 worker MIME 而不是文件接口。线上 `/file/download` 实测返回 `application/pdf` + 真 PDF；但 nginx 把 `.mjs` 当 `application/octet-stream`，pdfjs 的 module worker 被拒。`vite.config.ts` 已用 `assetFileNames` 把 `pdf.worker.min-*.mjs` 输出为 `.js`（线上 `.js` = `application/javascript`），垫片插件正则同步支持 `.js`。新增/升级 pdfjs 时勿把 worker 改回 `.mjs`，除非同步修 nginx mime.types。
