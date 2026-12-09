# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## 后端联调（rural_areas）

后端是 Spring Boot 服务：业务接口统一 `/api` 前缀，附件下载 `/file/download`（免鉴权）。响应信封为 `{ errorCode: "0" 成功 | "1" 业务失败 | "401" 未登录, message, success, data }`，鉴权请求头 `token: <jwt>`。接口字段见后端仓库 `docs/api-contract.md`。

### 环境地址（2026-12-06 实测）

| 用途 | 地址 | 说明 |
| --- | --- | --- |
| 线上 API 网关 | `http://8.153.180.201:8082` | nginx/1.24.0，已把 `/api/`、`/file/` 反代到 Spring Boot；根路径是旧版 Vue 管理端 |
| 线上前端站 | `http://8.153.180.201:8081` | React 静态站，**已自带 `/api/`、`/file/` 同源反代**，`POST /api/user/login` 实测返回后端信封 |
| 本地后端 | `http://127.0.0.1:8080` | `server.port=8080`、`context-path: /`，需自行启动 |

后端 CORS 白名单包含 8081 / 8082，**不含 localhost**：带 `Origin: http://127.0.0.1:5173` 的请求（无论直连 8082 还是经 Vite 代理转发）都会返回 `403 Invalid CORS request`（实测）。`vite.config.ts` 已在代理转发前剥离 `Origin`/`Referer`（`stripCrossOriginHeaders`），所以前端用同源相对路径即可联调；线上 8081 在白名单内，不需要这层处理。

```bash
# 1. 复制环境变量模板
cp .env.example .env.local

# 2. 选后端（改 .env.local 的 API_PROXY_TARGET，填服务根，不要带 /api）
#    线上网关：API_PROXY_TARGET=http://8.153.180.201:8082  （推荐，后端已常驻）
#    本机后端：API_PROXY_TARGET=http://127.0.0.1:8080      （需先配置 DB_* / JWT_SECRET 并 mvn spring-boot:run）

# 3. 启动前端
pnpm dev
```

- `vite.config.ts` 按前缀把 `/api` 与 `/file` 代理到 `API_PROXY_TARGET`，前端始终用同源相对路径；同时剥离浏览器的跨域头（见上）。配置会归一化粘贴进来的 `.../api` 根地址，避免拼成 `/api/api/user/login`。改 `.env.local` 后 Vite 会自动重启；若未生效，手动重启 dev server。
- 登录走 `POST /api/user/login`（`{ mobile, password }`），成功后后端返回 JWT 与用户、角色信息，前端存为会话并在后续请求带 `token` 请求头。登录账号由后端 `POST /api/user/create` 创建，初始化 SQL 不含用户数据（连线上网关时用真实账号，不是演示账号）。
- 未登录访问任意业务页面会跳转 `/login?redirect=<原路径>`，登录后自动回到原页面；`errorCode: "401"`（票据过期/失效）同样会清除登录态并跳回登录页。
- **生产部署**：静态站与 API 同源即可，`VITE_API_BASE_URL` 保持留空（线上 8081 已反代，无需额外配置）。若换成没有反代的静态站，需给 nginx 加 `/api/`、`/file/` 反代；**不要**用 `VITE_API_BASE_URL` 跨域直连，CORS 会拒绝预检。
- 仅开发环境：后端不可达（代理 5xx / 网络异常）时，登录页提示「无法连接后端服务」并出现「使用演示账号进入」，方便无后端预览；生产构建不含该入口。后端可达但账号密码错误时显示后端原文（如「账号或密码错误」），不会触发演示入口。

## 首页实时数据接入（线上真实契约，2026-12-06 实测）

首页四个模块已接线上 8082 网关。**注意：线上后端与本地 `rural_areas` 代码 / `docs/api-contract.md` 不是同一版本，字段以线上实测为准**，本地文档里的部分命名（如影音 `type` 的含义、角色字典）不适用。

| 模块 | 接口 | 实测字段 |
| --- | --- | --- |
| 轮播图（现场影音） | `GET /api/video/listVideoData?pageNum=&pageSize=` | 分页 `data.dataList`：`{ id, gmtCreate, title, type, remark, fileNameList }` |
| 常用服务（角色菜单） | 登录返回的 `roleId` / `roleName` | 角色字典 `POST /api/user/getRole`：`{1:超级管理员, 2:业主, 3:施工单位, 4:监理}` |
| 整体进度 | `GET /api/tender/getTendersList` + `GET /api/progress/getTenderProgressList?projectId=&tenderId=` | 进度分组 `projectTypes[].detailProcess.items[].totalNum`（累计百分比） |
| 位置服务 | `GET /api/tender/getTendersList` 的 `projectTypeList` | `dimension`（经度）、`longitude`（纬度）；`/file/download?fileName=` 免鉴权 |

关键约定：

1. **「是否app显示」字段就是影音的 `type`**：线上实测值为 `"是"` / `"否"`（服务端也支持 `?type=是` 过滤），本地代码版本里 `type` 是"施工技术及要求 / 现场视频及图片"。判定与真值集合集中在 `src/services/homeApi.ts` 的 `isVideoAppDisplayed()` / `VIDEO_APP_DISPLAY_FIELDS`，后期改字段名只需改这一处。只有「是」的记录才会把 `fileNameList` 渲染成轮播附件；`[]` 是有效结果，**不会**回落 mock 图片。
2. **角色菜单配置化**：规则集中在 `src/constant/homeMenu.ts`，当前为业主/监理/超管全部显示，施工单位隐藏「监理日志」（其余保留）。`roleId` 优先、`roleName` 兜底，未配置的角色默认全部显示。
3. **整体进度不区分标段**：遍历 `getTendersList` 拿到的所有标段分别拉进度，汇总全部工程量后按工程类型分组；单标段失败（无数据 / 数据范围权限）只跳过该标段。算法沿用原 `ProgressBars` 口径——所有工序 `totalNum` 算术平均并四舍五入，独立留在 `overallProgressAlgorithm()` 便于后期替换（需求已明确算法待定，不是简单加减乘除）。非超管用户会看到后端按绑定项目/标段过滤后的结果，属正常行为。
4. **坐标语义**：`dimension` = 经度、`longitude` = 纬度（PC 原系统 `new AMap.LngLat(dimension, longitude)` 与后端实体注释一致；前端 `position.ts` 里的旧注释写反了，仅适用于旧 mock 数据）。`fetchEngineeringPositions()` 归一为 `{lng, lat}` 后按登录账号隔离缓存到 `biyang.engineering.apiPositions.v1`，`LocationMap` 合并后端点位与静态点位，手动定位记录优先级最高，其它页面行为不变。
5. **演示兜底**：`src/hooks/useHomeData.ts` 只在「真实登录且持有 JWT」时请求后端；演示登录（无 token）或单模块接口失败时，对应模块回落本机演示数据，标题旁会出现「· 演示数据」。这样避免业务接口 401 把演示登录用户误踢回登录页。切换账号时缓存与内存数据立即失效，不会串用。

## 全站目录数据接入（2026-12-06）

除首页四模块外，**所有有对应后端只读接口的页面**也已接入真实数据。做法不是逐页改请求，而是建一层统一目录数据服务，把线上 camelCase 字段映射成前端既有的 `DB_DATA`（snake_case）表结构：

| 文件 | 职责 |
| --- | --- |
| `src/services/catalogApi.ts` | 按线上实测字段抓取并映射项目区树、进度、定位图标、通知单、标段资料、日报、影音、用户/角色；单个接口失败只跳过对应表 |
| `src/services/catalogStore.ts` | 运行时数据表容器 + 订阅（version / meta），按账号隔离 |
| `src/context/CatalogProvider.tsx` | 真实登录且持有 JWT 时加载；成功后替换数据并触发路由子树重挂载；切换账号/演示登录/目录接口失败时回落静态 mock |
| `src/constant/rural_areas-data.ts` | `DB_DATA` 改为代理，始终指向运行时数据；`progressOf()` 跟随真实数据并采用后端工序中文名 |

因为 `DB_DATA` 是代理，**所有沿用它的页面与工具函数零改动即可生效**：项目信息 / 项目详情、标段总览 / 详情、工程量列表 / 标段工程列表 / 工程详情、全局搜索（`searchAll`）、标段进度（`tenderProgress`）、首页进度兜底、媒体兜底、地图点位。

接入的接口（均为线上 8082 实测字段）：

- `GET /api/project/getBackendProjectIndex` → 项目区 → 标段 → 工程量整棵树（含 `standards`、`quantity`、`contractPrice`、`dimension` / `longitude`，以及每个工程量节点的 `environmentImageList` / `drawingImageList`）
- `GET /api/progress/getTenderProgressList?projectId=&tenderId=`（逐标段）→ 工序进度明细，工程详情「施工进度」直接显示后端工序中文名与累计值
- `GET /api/projectType/getPositionIconList` → 定位图标附件（`roadIconList`），单独写入 `project_type_position_icon`，**不与整树工程图片混用**
- `GET /api/tenderData/listTenderData`、`/api/notice/listNotice`、`/api/notice/getAllNoticeType`、`/api/dailypaper/getDailyPaperList`、`/api/video/listVideoData` → 标段资料、通知单、通知类型、日报、影音附件（分页统一 `{dataList, total}`）
- `POST /api/user/getPages`、`/api/user/getRole` → 用户/角色表
- `POST /api/progress/update` → 工序进度写入（写操作，见下方「工序进度更新」）
- 附件统一拼 `/file/download?fileName=`（免鉴权），地址绝对化后存入 `stored_path`

**坐标交换**：线上 `dimension` = 经度、`longitude` = 纬度；前端 `DB_DATA` 历史语义是 `longitude` = 经度、`dimension` = 纬度（`position.ts` 据此解析）。`catalogApi` 映射时交换两者，保证首页点位缓存与详情页静态解析两条链路一致。

**仍保持本机演示数据（无对应后端接口，或按需求保留）**：

- 工程详情「审批流程」`ProgressFlow`——按需求暂不接入数据。
- 节点审批——纯前端交互模块，后端无对应写接口。施工日志 / 监理日志与监理通知单均已接入独立后端模块（见 `prompts/施工日志与监理日志-前端提示词.md` 与 `docs/supervisor-notice-api.md`）；旧 `notice` 表仍只用于只读列表与全局搜索，与通知单交互模块互不干扰。

**知识库（政策 / 规范已接线上接口）**：

- 页面：首页知识库入口 `/knowledge` 保留「政策文件 / 规范文件」两个分类入口；`/policies`、`/standards` 是各自的分类列表页，结构与其他内页一致：`PageHeader` 大标题 + 统一面包屑（首页 / 知识库 / 当前分类）+ 搜索框 + 文件列表。点击文件行直达独立详情页 `/documents/:id`（面包屑为首页 / 知识库 / 当前分类 / 文件名），不再有预览抽屉这一层，详情页也没有「查看详情」按钮；返回对应分类列表。
- 详情页「查看优先」布局：`PageHeader` 之后直接是附件切换（多附件时）与预览区，PDF / 图片预览区高度 `min(78vh, 900px)`（移动端 `74dvh`），PDF 内容在阅读器内滚动翻页；不支持在线查看 / 无附件时预览区改为内容自适应高度，避免整屏留白；下载 / 删除 / 返回按钮紧跟预览下方，字段信息（`FieldGrid`）退到页面末尾。实测桌面预览区从 472px 上移到 217px、首屏可见 428→683px，移动端 551→217px、293→626px，缓解「页面滚动 + 阅读器内部滚动」双层嵌套，下载按钮也不再需要滚到页底。
- 列表：`components/FileLibrary.tsx` 每屏 10 条、下拉触底加载；主名称显示后端 `fileNameList[0]`（真实附件文件名，超出省略号），后端 `fileName` 作为业务标题放在副信息；搜索与全局搜索都能命中真实文件名。列表与详情的下载按钮都有「下载中 / 正在下载」状态与 toast，完成后给出结果。
- 查看：`components/DocumentViewer.tsx` 是详情页阅读器（预览抽屉已移除）。**PDF 保持 `pdfjs-dist` 逐页 canvas 渲染**：滚动翻页、上一页/下一页、页码跳转、缩放/适应宽度、新窗口打开与下载；新增一键「⤢ 全屏」沉浸模式（只切换外层 CSS `position: fixed`，同一实例不重新加载 PDF，Esc / 工具条退出，全屏时锁定页面滚动），阅读区从 612px 提升到整屏 900px。**图片复用 `components/MediaLightbox.tsx`**：内嵌等比预览，点击图片或「⤢ 放大查看」打开微信式全屏看图（双指缩放 1–5×、放大后拖拽、单击/Esc 关闭、右下角下载）；图片分支不再使用 ±25% 缩放。`MediaItem.fileName` + `downloadImage(url, fileName?)` 让灯箱下载使用真实附件名（`/file/download?fileName=` 地址无法从 pathname 推断文件名）。其他格式明确提示「不支持在线查看」并提供下载。移动端工具条收敛「适应 / 新窗口」，优先保留翻页、全屏、缩放、下载。
- 上传：`src/pages/Documents.tsx` 标题右侧「上传文件」按钮 → `components/KnowledgeUpload.tsx` 弹窗，分类随当前页面固定，可一次选多个文件；后端不限制类型，前端允许常见文档 / 表格 / 演示 / 图片 / 文本 / 压缩包（单个 ≤ 200 MB），不支持的格式与空文件、超限文件会被拦截。成功后 `requestKnowledgeRefresh()` 由服务器重建列表，不在本机回显。上传按钮对所有角色可见（写权限由后端判定）；演示账号点击提交会提示改用真实账号，避免无票据触发 401 跳转。
- 文件名：字段值、页面大标题与下载按钮均为「正常显示 + 超出单行省略号」，完整名称可通过 `title` 悬停查看；下载按钮只写「下载文件」，文件名放在 `title`/`aria-label`，避免长文件名撑破布局。不支持在线查看的提示区例外：长附件名按字符换行并居中完整展示（仍保留 `title`），说明按语义分句折行，不会被卡片裁切。
- 删除权限：后端 `policy_document` 表与列表接口都没有上传人字段（只有 `id/fileName/type/gmtCreate/gmtModified/isDeleted`），删除接口也不校验身份。前端按"仅超级管理员（roleId=1，真实登录）可删"收紧：列表行与详情页的删除按钮对其他角色彻底隐藏；上传仍对所有真实账号开放。若要做到严格「只有上传人可删」，需后端加 `create_by` 并记录/返回/校验，重新发版。
- 接口：`GET /api/policyDocument/listPolicyDocumentData?type=政策|标段规范&pageNum=&pageSize=`（行 `{id,gmtCreate,fileName,type,fileNameList}`）、`POST /api/policyDocument/add`（multipart `files` 重复 + `fileName` + `type`）、`POST /api/policyDocument/delete` `{id}`；附件走 `/file/download?fileName=`。
- 数据入口：`services/knowledgeApi.ts` 唯一负责拉取与回落；`getAllKnowledgeDocs(version)` 合并两类按日期倒序（入口计数、全局搜索用），分类页用 `getKnowledgeDocs(kind, version)`。调用方必须传入 `useKnowledgeVersion()` 的版本号（React Compiler 会按入参缓存模块函数）。上传 / 删除只发写请求，成功后重拉服务器列表；演示登录使用 mock。
- 列表触底加载用滚动事件判断哨兵位置，不用 `IntersectionObserver` 的初始回调：列表高度接近视口时哨兵首屏就在 rootMargin 内，初始回调会被「必须真实滚动」的守卫挡掉，之后状态不变就不再回调。

**监理通知单（独立数据表 / 独立接口）**：

- 前端：`services/supervisorNotices.ts` + `pages/Notices.tsx`（列表 / 发起）+ `pages/NoticeDetail.tsx`（时间线 / 回复 / 审核）；演示表 `biyang.supervisor.notices.v2` 与旧 mock 隔离。
- 后端：`rural_areas` 中 `com.ruralareas.supervisornotice` 包 + `db/supervisor_notice_schema.sql` 两张新表，接口 `/api/supervisorNotice/*`；仅监理发起，仅施工单位回复，业主只看已通过，监理（及超管兜底）通过/驳回，驳回后原回复人重新回复。
- 新表需手工执行建表脚本后接口才可用；线上旧后端尚未部署该模块时前端会回落空态并提示错误。
- 首页四模块仍由 `homeApi.ts` 独立加载（已验证），与目录数据指向同一后端、口径一致。

**数据来源标记**：`PageHeader` 统一读取 `catalogStore` 状态——演示登录或目录数据回落时显示「本机演示数据」，实时数据但部分辅助接口失败时显示「部分数据未同步：…」，全部成功时不打扰用户。非超管账号看到的数据范围是后端按绑定项目/标段过滤的结果（实测施工单位账号只返回 4 项工程），属正常行为。

## 工序进度更新（零本地缓存）

工程详情「施工进度」的编辑统一走 `POST /api/progress/update`，契约来自 `rural_areas` 的 `ProgressController` / `ApiDtos.ProgressUpdateRequest` / `ProgressServiceImpl.update`：

| 字段 | 值 | 说明 |
| --- | --- | --- |
| `proTypeId` | 工程量 id | 决定进度归属 |
| `items[].key` | 进度项字典 key | 必须由后端 `ProcessItemDict` 校验通过 |
| `items[].dayNum` | **本次新增量** | 后端按 `previousTotal + dayNum` 得到新累计值，要求 0-100 且累计 ≤ 100 |
| `items[].totalNum` | 目标累计值 | 后端当前忽略，按 DTO 一并提交 |

界面填的是「累计进度」，`services/projectProgress.ts` 的 `buildProgressPayload()` 统一换算成增量 `dayNum = 目标累计 - 当前累计`；累计值不允许回退（后端拒绝负增量）。成功后 `requestCatalogRefresh()` 重拉目录由服务器重建，不写 localStorage、不回写 `DB_DATA`；演示登录 / 回落态隐藏编辑按钮。保存结果用模块级一次性文本跨重挂载提示（与工程图片、工程详情更新一致）。

## 工程图片：整树服务器数据绑定（零本地缓存）

工程详情「概览 → 工程图片」**只显示服务器上的图片，不做任何本机缓存**：无 localStorage 键、无 dataUrl 回显、无 mock 假图回落；演示登录或未登录时直接显示空态提示。数据按后端 `getBackendProjectIndex` 的三层结构（项目区 → 标段 → 工程量）绑定，不再单独发图片查询：

| 后端字段 | 写入 `file_attachment` | 展示分类 |
| --- | --- | --- |
| 工程量节点 `environmentImageList` | `business_type=project_type_icon`、`business_id=工程量 id` | 现场照片 |
| 工程量节点 `drawingImageList` | 同上 | 设计图纸 |
| `getPositionIconList` 的 `roadIconList` | `business_type=project_type_position_icon` | 定位图标（隔离存放，不混入工程图片） |

- 附件统一经 `apiFileUrl()` 拼成 `/file/download?fileName=` 绝对地址（免鉴权）；`image_kind` 区分来源，概览图片区与「资料」页签的「工程图片」分组共用同一份数据。

**上传接口契约**（`POST /api/projectType/uploadImages`，multipart）：

| 字段 | 值 | 说明 |
| --- | --- | --- |
| `files` | 重复字段，多个 `File` | 图片文件 |
| `proTypeId` | 工程量 id | 决定图片归属的工程量 |
| `category` | `environment` / `drawing` | 决定写入 `environmentImageList`（现场照片）还是 `drawingImageList`（设计图纸） |

契约来源：本地 `rural_areas` 这份分支（xiexiao / 0b3eca3）**只有** `uploadPositionIcon`（定位图标专用，写 `roadIconList`），比线上版本旧；`uploadImages` 的入参与 `category` 枚举来自 8082 上旧版 PC 管理系统前端 bundle 的真实调用，并已用线上实测确认（上传后整树对应列表新增文件名）。删除对应 `POST /api/projectType/deleteImage`，入参 `{ proTypeId, category, fileName }`（本次联调的测试图片已用它清理）。

- 上传面板先选「现场照片 / 设计图纸」再选来源，选择结果直接作为 `category` 传给后端；接口只返回成功、不返回文件名，因此成功后不本机回显，而是 `requestCatalogRefresh()` 让 `CatalogProvider` 重新拉取整棵树，由服务器数据重建列表（端到端验证确认上一次注入的假图会消失，列表完全由服务器重建）。上传提示用模块级一次性文本跨子树重挂载保留（纯字符串，不是图片缓存）。
- 上传需真实登录态；图片按工程量 id 隔离，最多 9 张、单张 ≤ 10 MB。

**地图 DOM 隔离**：`LocationMap` 把高德 SDK 容器作为 React **不渲染任何子节点**的独占节点，加载提示、定位按钮与兜底层改为兄弟覆盖层（绝对定位）。此前 React 条件渲染的子节点与 SDK 注入的 DOM 混在同一容器，SDK 重排后 React 卸载会抛 `NotFoundError: removeChild`（SPA 连续导航 / 目录刷新时偶发）。首页与工程详情共用该组件，修复后已验证瓦片、定位控件与多视口布局均正常。

## 工程详情统一更新接口（详情 / 位置，2026-12-06 晚）

工程详情页的**详情字段编辑**与**位置更新**统一走 `POST /api/projectType/update`（`application/json`）；按需求，**图片上传仍保持** `POST /api/projectType/uploadImages`，不走本接口。

**入参契约**（本地 `rural_areas` 的 `ProjectTypeUpdateRequest` + 线上 8082 可逆实测 + 8082 上 PC 原系统 `ProjectTypeDialog` 提交）：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | Long | 是 | 工程量 id |
| `type` | String | 是 | 工程类型 code，后端 `trim().toUpperCase()` |
| `name` | String | 是 | ≤128 字符 |
| `standards` / `quantity` / `description` | String | 否 | 清空传 `''` |
| `contractPrice` | BigDecimal | 否 | 空值传 `null` |
| `tenderId` / `projectId` | Long | 是 | 所属标段 / 项目区 |
| `dimension` | String | 否 | **线上扩展**：经度 |
| `longitude` | String | 否 | **线上扩展**：纬度 |

- 本地源码 DTO 没有 `dimension` / `longitude`，线上版本扩展了这两个坐标字段（PC 端 `ProjectTypeDialog` 提交时带上，线上实测写入原样生效）。坐标语义 `dimension`=经度、`longitude`=纬度，与整树一致；`catalogApi` 映射整树时交换成前端语义（`row.longitude`=经度 / `row.dimension`=纬度），`engineeringUpdate.ts` 构造 payload 时统一交换回去。
- **全量覆盖**：后端 `updateById` 会把未提交字段写成 null，因此 `buildUpdatePayload()` 每次都从当前运行时行取全量字段再合并 patch，漏传会清空数据。传 `null` 的字段后端忽略不更新（MyBatis-Plus 默认策略），清空请用 `''`。
- **图片不属于本接口**：线上实测 `update` 会完全忽略 `environmentImageList` / `drawingImageList`（只传 1 张试探，读回仍是 2 张），因此图片上传保持 `uploadImages`、删除用 `deleteImage`，见上一节。所有联调写入的测试坐标已恢复为空。
- 统一收敛到 `services/engineeringUpdate.ts`（全站唯一 `apiPost('/api/projectType/update')` 调用点）：`updateEngineeringDetails()` / `updateEngineeringPosition()` 都走 `updateEngineering()`，成功后即时同步运行时行 + `requestCatalogRefresh()` 重拉整树由服务器重建。更新结果提示用模块级一次性文本跨 `key={version}` 重挂载保留（纯字符串，不存业务数据）。
- `services/position.ts`：位置更新不再写 `biyang.engineering.positions` 本机坐标覆盖；`engineeringPosition()` 以服务器整树数据为准（`readApiPoints()` 仅作首页点位回落），保存成功后同步首页点位缓存 `biyang.engineering.apiPositions.v1`。演示登录 / 回落态禁用编辑与位置上传。
- 概览新增「编辑详情」面板（名称 / 类型 / 规格 / 数量 / 综合单价 / 描述）与统一更新结果提示条；图片上传入口保持在「工程图片」区不变。

**地图异步定位防御**：`LocationMap.locateCurrent()` 的定位回调是异步的，期间目录刷新可能重挂载并 `destroy()` 地图；回调现在先校验 `mapRef.current === map` 再操作，并包 try/catch，避免高德 SDK 在已销毁的 map 上抛 `Cannot read properties of undefined (reading 'getAllOverlays')`（`cleanup` 的 `destroy()` 同样加防御）。此前 `position.ts` 去掉本机覆盖后详情页 `autoLocate` 更易触发该路径，端到端验证已确认 console 0 错误。
