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

除以上四个模块外，其余页面数据仍是本机演示数据。
