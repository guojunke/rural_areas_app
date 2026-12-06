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
- 演示登录（无 token）与单模块接口失败时首页自动回落 mock 并标注「· 演示数据」，避免业务接口 401 误踢回登录页；切换账号数据立即失效。除首页四模块外其它页面仍是 mock。
