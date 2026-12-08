# 泌阳前端项目长期记忆

## 协作方式
- 用户明确要求：**不要"用户说一点、AI 改一点"的挤牙膏式调整**。收到一条具体反馈时，要主动把它当作线索，整体评估相关联的问题，一次性成体系地优化，并说明评估依据（最好用实测数据/截图，而不是凭感觉）。

## 前后端联调约定（2026-12-06 起）
- 后端 rural_areas：端口 8080、context-path `/`，业务接口 `/api`、附件 `/file/download`；响应信封 `errorCode`（`"0"` 成功 / `"401"` 未登录），鉴权请求头 `token`。
- 线上地址（实测）：API 网关 `http://8.153.180.201:8082`（nginx 已反代 `/api`、`/file`）；前端静态站 `http://8.153.180.201:8081` 已同源反代，生产 `VITE_API_BASE_URL` 留空即可，不要跨域直连（预检会被 CORS 拒）。
- 前端 dev 代理读 `.env.local` 的 `API_PROXY_TARGET`（当前线上 8082，模板默认本机 8080），**填服务根、不带 `/api`**；配置会归一化粘贴进来的 `.../api`，避免 `/api/api/user/login`。
- **CORS 坑**：后端白名单不含 localhost，浏览器带 `Origin: http://127.0.0.1:5173` 经代理转发会被拒 `403 Invalid CORS request`；`vite.config.ts` 已在代理里剥离 `Origin`/`Referer`，勿删。
- 登录态存 `biyang.auth.session.v1`（localStorage / sessionStorage），全站由 `RequireAuth` 守卫；401 事件清除登录态并跳登录页；真实账号需后端 `/api/user/create` 创建。

## 线上后端真实字段契约（2026-12-06 实测，优先级高于本地代码文档）
- **线上 8082 与本地 `rural_areas` 代码 / docs/api-contract.md 不是同一版本**：角色字典实测 `{1:超级管理员,2:业主,3:施工单位,4:监理}`（本地是 2 项目管理员/3 现场人员）；现场影音 `listVideoData` 的 `type` 实测是「是否app显示」标志 `"是"/"否"`（本地文档里是"施工技术及要求/现场视频及图片"）。接任何接口前先实测线上字段，别照本地文档。
- 坐标语义：`projectTypeList` 的 `dimension`=经度、`longitude`=纬度（PC 原系统 `AMap.LngLat(dimension, longitude)` 确认）；前端 `services/position.ts` 里针对旧 mock 数据的注释写反了，勿据此解析线上数据。
- 首页四模块已接 API：轮播（`/api/video/listVideoData`，仅渲染"是"）、常用服务菜单（`constant/homeMenu.ts` 配置化，施工单位仅隐藏监理日志）、整体进度（`getTendersList` 遍历标段 + `getTenderProgressList`，算法留在 `homeApi.ts` 的 `overallProgressAlgorithm()` 待后期替换）、位置服务（坐标按账号隔离缓存 `biyang.engineering.apiPositions.v1`）。见 README「首页实时数据接入」。
- 演示登录（无 token）与单模块接口失败时首页自动回落 mock 并标注「· 演示数据」，避免业务接口 401 误踢回登录页；切换账号数据立即失效。
- **查接口契约的可靠路径**：本地 `rural_areas`（分支 xiexiao / 0b3eca3）比线上旧（`uploadImages` / `deleteImage` / 整树 `environmentImageList`、`drawingImageList` 本地都没有）；线上 8082 的 Swagger / `v3/api-docs` 未开放（路径被 SPA fallback 吞掉）。最权威的入参来源是 8082 根页面 `assets/index-*.js` 入口 bundle → 提取懒加载 chunk 列表 → 在 `assets/projectType-*.js`、`assets/EngNumManage-*.js` 等业务 chunk 里找真实 FormData 封装与调用方，再配合线上实测确认。

## 全站目录数据接入（2026-12-06 起）
- **不要再逐页接接口**：`DB_DATA` 是代理，指向 `services/catalogStore.ts` 的运行时数据表；`services/catalogApi.ts` 把线上字段映射成 snake_case 表，`context/CatalogProvider.tsx` 在真实登录后加载；**内页仍用 `key={version}` 重挂载子树，首页例外（见「首屏闪烁优化」章节）**。新增页面直接读 `DB_DATA.xxx` 即可自动用真实数据，页面/工具函数（progressOf、tenderProgress、searchAll、media.ts、LocationMap）零改动生效。
- 加载范围：项目区树（`getBackendProjectIndex`）、逐标段进度（`getTenderProgressList`）、定位图标、通知单/类型、标段资料、日报、影音附件、用户/角色；辅助接口单失败只跳过，目录接口失败整体回落 mock。
- 未登录 / 演示登录 / 接口失败 → 回落静态 mock；切换账号立即失效；`PageHeader` 统一显示「本机演示数据」或「部分数据未同步」。
- 线上坐标 `dimension`=经度、`longitude`=纬度，映射时交换写入 DB_DATA（`position.ts` 按 `longitude`=经度解析），保证首页点位缓存与详情静态解析一致。
- 排除项（保持 mock）：工程详情审批流程 `ProgressFlow`（用户指定）、政策/规范文件（无接口）、节点审批（无对应写接口）。施工/监理日志与监理通知单已有独立后端模块；旧 `notice` 表仍只用于只读列表/全局搜索。
- 接任何新接口前仍先实测线上字段；`/tmp/biyang-pages-probe.mjs` 是字段探测模板，未知路径返回 `errorCode:"500"` 而非 404。

## 工程图片 / 地图 DOM 约束（2026-12-06 晚，勿回退）
- 工程图片**只认服务器、零本地缓存**：整树每个工程量节点的 `environmentImageList`（现场照片）/ `drawingImageList`（设计图纸）写入 `file_attachment` 的 `project_type_icon` + `image_kind`；`getPositionIconList` 的 `roadIconList` 单独写 `project_type_position_icon`，**不得混入概览图片**。本地 `ProjectTypeVo.java` 没有这两个图片字段，线上 8082 才有，别照本地文档。
- 上传走 `POST /api/projectType/uploadImages`（multipart）：重复字段 `files` + `proTypeId`（工程量 id）+ `category`（`environment`=现场照片 / `drawing`=设计图纸，与整树两个图片列表一一对应）。**不要用 `uploadPositionIcon`**——那是定位图标 `roadIconList` 专用。本地 `rural_areas` 这份分支没有 `uploadImages`，契约来自 8082 上旧版 PC 前端 bundle + 线上实测；删除用 `deleteImage({proTypeId, category, fileName})`。上传面板必须先选分类再选来源；接口只返回成功、不返回文件名 → `requestCatalogRefresh()` 重拉整树由服务器重建列表，不本机回显/持久化；提示用模块级一次性文本跨 `key={version}` 重挂载保留。演示登录显示空态。`EngineeringPhotos` 不要订阅 `useCatalogVersion`（与 Provider 的 key 重挂载重复）。
- **`LocationMap` DOM 隔离（硬约束）**：高德 SDK 容器 `.location-map__canvas` 必须是 React **不渲染任何子节点**的独占节点；加载提示 / 定位按钮 / 兜底层只能是 `.location-map` 下的兄弟绝对定位覆盖层。否则 SDK 重排容器 DOM 后 React 卸载会抛 `NotFoundError: removeChild`（SPA 连续导航 / 目录刷新时偶发，错误报告在 `<button>` 上，硬刷新正常）。首页与工程详情共用该组件。
- 验证模板：`/tmp/biyang-images-verify.mjs`（42 项端到端）、`/tmp/biyang-map-stress.mjs`（导航+刷新压力测试 + `Node.prototype.removeChild` 补丁）、`/tmp/biyang-update-verify.mjs`（29 项统一更新）。**验证断言不要硬编码共享测试环境的业务数据数量**（如某工程量有几张图），应以线上整树实时结果作动态基准，否则其他客户端改动数据会造成误报。

## 工程详情统一更新（2026-12-06 晚，勿回退）
- **详情字段 + 位置**统一走 `POST /api/projectType/update`（JSON 全量）：`{id,type,name,standards,quantity,contractPrice,description,tenderId,projectId,dimension,longitude}`。本地 `rural_areas` 的 `ProjectTypeUpdateRequest` 没有坐标字段，线上版本扩展了 `dimension`=经度 / `longitude`=纬度（PC 前端 bundle + 线上可逆实测确认）。**图片不走此接口**：实测 `environmentImageList`/`drawingImageList` 被后端完全忽略，图片上传保持 `/api/projectType/uploadImages`，删除用 `deleteImage`。
- 唯一调用点 `services/engineeringUpdate.ts`：`buildUpdatePayload()` 必须提交全量字段（后端 `updateById` 会清空漏传字段）；传 `null` 不更新（清空用 `''`）；坐标语义要与 `catalogApi` 的交换反向还原。成功后 `requestCatalogRefresh()` 由服务器重建，提示用模块级一次性文本跨 `key={version}` 重挂载保留。
- `position.ts` 不再写本机坐标覆盖 `biyang.engineering.positions`；`engineeringPosition()` 以服务器整树数据为准，保存成功后同步首页点位缓存 `biyang.engineering.apiPositions.v1`。演示 / 回落态禁用编辑与位置上传。
- `LocationMap.locateCurrent()` 异步定位回调**必须**先校验 `mapRef.current === map` 再操作地图并包 try/catch，`cleanup` 的 `destroy()` 同样；否则目录刷新重挂载时高德 SDK 会抛 `getAllOverlays` 未定义异常。

## 监理通知单独立模块（2026-12-08，勿与旧 notice 表混淆）
- 前端 `services/supervisorNotices.ts` + `pages/Notices.tsx`（列表/发起）+ `pages/NoticeDetail.tsx`（时间线/回复/审核，路由 `/notices/detail/:id`）；演示表 `biyang.supervisor.notices.v2`，不要回退到旧 v1 或写日志表。
- 后端 `rural_areas` 包 `com.ruralareas.supervisornotice` + `db/supervisor_notice_schema.sql`（两张新表），接口 `/api/supervisorNotice/*`；角色矩阵：4 监理发起+审核、3 施工回复、2 业主只看 approved、1 超管审核兜底；驳回后仅原回复人可重新回复，驳回意见必填。
- 附件 `business_type = supervisor_notice_entry`；列表取首轮内容/图片，审核意见取最新回复轮次；时间线按 round 倒序展示。线上 8082 尚未部署该模块，需执行 SQL + 发版 jar 后真实登录才可用。
- 验证模板 `/tmp/biyang-notices-verify.mjs`（四角色 25 项端到端）；此环境 Chrome CDP 必须带 `--no-sandbox --disable-gpu`。
- 断言注意：目录刷新重挂载异步，通知条 / 输入控件要 `waitFor` 条件而非立即读 DOM。

## 首屏闪烁优化（2026-12-08，勿回退）
- **`CatalogProvider` 首页禁止 `key={version}` 重挂载**：实测目录数据到位时整树重挂载会让 `.reveal` opacity 1→0 重播动画、地图 destroy 重建，是首屏闪烁主因。首页分支用无 key 的 `<Fragment>`，由 `Home` 与 `LocationMap` 各自订阅 `useCatalogVersion()`；内页保持重挂载不变。
- **首页首屏用常驻 `LoadingVeil` 盖住演示数据**：`useHomeData.loading` 为 true 时遮罩不透明，接口全部返回后延迟 100ms 再淡出 320ms，保证 mock→真实的内容替换全程在遮罩下完成。演示登录 `loading=false`，不显示遮罩。
- **`LocationMap` 点位增量同步**：marker 按 id 复用（新增/移动/删除），目录刷新不再重建地图实例；canvas 用 `is-ready` 淡入，hint 常驻 DOM 用 `is-hidden` 淡出。旧的 DOM 隔离与定位回调校验约束继续有效。
- 验证：`/tmp/biyang-flicker-measure.mjs`（50ms 高频采样对比跳变时间线）、`/tmp/biyang-flicker-regression.mjs`（5 项回归，动态基准不硬编码数量）。

## 后端进度接口空 type 陷阱（2026-12-08，勿回退）
- MyBatis-Plus `.eq(condition, column, value)` 的 **value 先于方法调用求值**：写 `type.trim()` 时即使 condition=false 也会 NPE。`ProgressServiceImpl.tenderProgress()` 已改为先归一 `normalizedType`（null/blank→null）再拼接条件，新增 `ProgressNullTypeTest` 覆盖不传 type 与传 type 两条路径。
- 前端 `fetchOverallProgress()` 故意不带 type（要汇总所有工程类型），所以该 NPE 会让首页整体进度静默变成「暂无进度数据」——`Promise.allSettled` 吞掉 500。排查首页进度为空时先实测这个接口。
