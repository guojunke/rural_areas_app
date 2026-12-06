# rural_areas 后端对外 API 梳理（App 接入版）

> 来源：`https://github.com/guojunke/rural_areas`（`main` 分支当前代码）
> 核对依据：Controller 源码、`WebConfig`、`AuthInterceptor`、`application.yml`、`docs/api-contract.md`、`db/data.sql`
> 共 **37 个对外端点**：36 个 JSON 接口 + 1 个文件下载接口。除特别标注外，均需要登录 token。

---

## 一、接入约定

### 1. Base URL

服务默认监听 `8080`，`context-path` 为 `/`：

```
http(s)://<服务器地址>:8080
```

业务接口统一前缀 `/api`；**唯一例外**是文件下载 `/file/download`。

### 2. 统一响应信封

所有 JSON 接口返回：

```json
{
  "errorCode": "0",
  "message": "",
  "success": true,
  "data": {}
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| errorCode | string | `"0"` 成功；`"1"` 业务失败；`"401"` 未登录/登录失效；`"500"` 服务端异常 |
| message | string | 失败原因，成功时为 `""` |
| success | boolean | 与 errorCode 对应 |
| data | any | 业务载荷；写操作通常为 `null` |

分页载荷统一为：

```json
{ "dataList": [], "total": 0 }
```

> **重要**：鉴权失败时 `AuthInterceptor` 写的是 HTTP 200，靠响应体 `errorCode: "401"` 判断，不要只依赖 HTTP 状态码。

### 3. 鉴权

1. 调用 `POST /api/user/login`，从 `data.token` 拿到 JWT。
2. 后续请求二选一携带：
   - `token: <JWT>`（推荐，兼容原 PC 前端）
   - `Authorization: Bearer <JWT>`
3. Token 默认有效期 720 分钟（`JWT_EXPIRE_MINUTES` 可配置），无 refresh 机制，过期需重新登录。
4. 免鉴权端点：
   - `POST /api/user/login`
   - `GET /file/download`
   - `OPTIONS` 预检请求

### 4. 通用入参

- 日期参数：`yyyy-MM-dd`，例如 `date=2026-12-06`
- 分页参数：`pageNum` 默认 `1`，`pageSize` 默认 `20`，服务端上限 `100`
- 时间字段：`gmtCreate` / `gmtModified`，格式 `yyyy-MM-dd HH:mm:ss`，时区 Asia/Shanghai
- 上传接口：`multipart/form-data`，多文件字段名统一为重复的 `files`
- 上传限制：单文件 `200MB`，整个请求 `500MB`

### 5. 数据范围（重要）

`roleId=1` 为超级管理员，可访问全部数据。其他角色（2 项目管理员、3 现场人员）由服务端按登录账号绑定的 `projectId` / `tenderId` 强制过滤：

- 请求未传 `projectId` → 自动回填本人绑定项目区
- 请求传了但与本人绑定不一致 → 业务错误「无权访问该项目区」
- 账号未绑定项目区 → 业务错误「当前账号未绑定项目区，无数据可见」
- 绑定了标段的用户，访问其他标段会被拒绝

App 端不要缓存跨账号数据，切换账号后应清空本地列表。

### 6. 常用枚举

| 类别 | 值 |
| --- | --- |
| roleId | `1` 超级管理员、`2` 项目管理员、`3` 现场人员 |
| 工程类型 type | `WELL` 井、`ROAD` 路、`BRIDGE` 桥、`DAM` 坝、`POOL` 塘、`GREEN` 绿化、`ELEC` 电、`SMART` 智能、`OTHER` 其他 |
| 通知单类型 | `开工通知`、`整改通知`、`停工通知`、`复工通知`、`验收通知` |
| 现场影音 type | `施工技术及要求`、`现场视频及图片` |
| 标段资料 type | `开工资料`、`过程资料`、`竣工资料`、`付款资料`、`验收资料` |

工程进度项字典通过 `GET /api/progress/getProcessItems` 动态获取，不要在 App 端硬编码。

---

## 二、接口清单

### 2.1 用户 `/api/user`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| POST | `/api/user/login` | 免 | JSON `{mobile, password}` | `{token, id, username, mobile, roleId, roleName, projectId, tenderId}` | 登录 |
| POST | `/api/user/getPages` | 是 | JSON `{keyword?, pageNum?, pageSize?}` | 分页：`{id, username, mobile, roleId, roleName, projectId, projectName, tenderId, tenderName}` | 用户列表 |
| POST | `/api/user/create` | 是 | JSON `{username, mobile, password, roleId, projectId?, tenderId?}` | `null` | `password` 长度 6-72；roleId=1 可不传 projectId |
| POST | `/api/user/update` | 是 | JSON `{id, username, mobile, roleId, projectId?, tenderId?}` | `null` | 改资料，不含密码 |
| POST | `/api/user/resetPassword` | 是 | JSON `{id, password}` | `null` | 单独重置密码 |
| POST | `/api/user/delete` | 是 | JSON `{id}` | `null` | 删除用户 |
| POST | `/api/user/getRole` | 是 | 无 | `{"1":"超级管理员","2":"项目管理员","3":"现场人员"}` | 角色字典 |

### 2.2 项目区 `/api/project`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/project/getProjectList` | 是 | 无 | `[{id, projectName}]` | 项目区下拉 |
| GET | `/api/project/getBackendProjectIndex` | 是 | Query `projectId?`, `tenderId?` | 项目区→标段→工程量整棵树 | 非超管会被限定到本人项目区 |
| POST | `/api/project/add` | 是 | JSON `{projectName}` | `null` | 新增项目区 |
| POST | `/api/project/update` | 是 | JSON `{id, projectName}` | `null` | 修改项目区 |
| POST | `/api/project/delete` | 是 | JSON `{id}` | `null` | 删除项目区 |

树节点结构（节选）：

```
{ id, projectName, standards, title, company, leader, phone,
  tenderList: [
    { id, tenderName, company, leader, phone, standards, title,
      projectTypeList: [
        { id, name, standards, description, quantity, contractPrice, type, typeName }
      ]
    }
  ]
}
```

### 2.3 标段 `/api/tender`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/tender/getTendersList` | 是 | Query `projectId?` | `[{id, tenderName, projectId, company, leader, phone, standards, title, projectTypeList}]` | 标段列表 |
| POST | `/api/tender/add` | 是 | JSON `{tenderName, projectId, company?, leader?, phone?}` | `null` | 新增标段 |
| POST | `/api/tender/update` | 是 | JSON `{id, tenderName, projectId, company?, leader?, phone?}` | `null` | 修改标段 |
| POST | `/api/tender/delete` | 是 | JSON `{id}` | `null` | 删除标段 |

### 2.4 工程量 `/api/projectType`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/projectType/getAllProjectType` | 是 | 无 | `{"WELL":"井", ...}` | 类型字典 |
| GET | `/api/projectType/getByTenderId` | 是 | Query `tenderId` | `[{id, type, typeName, name, standards, quantity, contractPrice, description}]` | 按标段查工程量 |
| POST | `/api/projectType/add` | 是 | JSON `{type, name, standards?, quantity?, contractPrice?, description?, tenderId, projectId}` | `null` | 新增工程量 |
| POST | `/api/projectType/update` | 是 | JSON `{id, type, name, standards?, quantity?, contractPrice?, description?, tenderId, projectId}` | `null` | 修改工程量 |
| POST | `/api/projectType/delete` | 是 | JSON `{id}` | `null` | 删除工程量 |
| GET | `/api/projectType/getPositionIconList` | 是 | Query `projectId?`, `tenderId?`, `type?` | 定位图标树 | 见下方结构 |
| POST | `/api/projectType/uploadPositionIcon` | 是 | multipart：多个 `files` + `proTypeId`；可选 `projectId`, `tenderId`, `typeName`, `type` | `null` | 只有 `files` 和 `proTypeId` 是必传 |

定位图标返回结构：

```
[
  { id, projectName,
    tendersVoList: [
      { tenderId, tenderName,
        projectTypePositionList: [
          { id, name, standards, type, roadIconList: [fileName] }
        ]
      }
    ]
  }
]
```

### 2.5 工程进度 `/api/progress`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/progress/getTenderProgressList` | 是 | Query `projectId`, `tenderId`, `type?`（必传 projectId/tenderId） | 进度分组列表 | 见下方结构 |
| POST | `/api/progress/update` | 是 | JSON `{proTypeId, items:[{key, dayNum, totalNum}]}` | `null` | 保存进度 |
| GET | `/api/progress/getProcessItems` | 是 | Query `type` | `{processName, items:[{key, label, unit}]}` | 进度项字典 |

进度列表结构：

```
[
  { name, type,
    projectTypes: [
      { projectName, tenderName, name, standards, type, typeName,
        detailProcess: {
          id, proTypeId,
          items: [{ key, label, dayNum, totalNum, unit }]
        }
      }
    ]
  }
]
```

> `dayNum` 是昨日新增，`totalNum` 是累计进度。保存时服务端把 `dayNum` 累加到已有累计值；请求里的 `totalNum` 只用于展示兼容，**不会覆盖**服务端累计值，且累计不得超过 100。

### 2.6 日进度报告 `/api/dailypaper`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/dailypaper/getDailyPaperList` | 是 | Query `date?`, `projectId?`, `tenderId?`, `pageNum?`, `pageSize?` | 分页：`{id, gmtCreate, projectName, tenderName, content}` | 只读 |

### 2.7 通知单 `/api/notice` + 文件下载

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/notice/getAllNoticeType` | 是 | 无 | `["开工通知", "整改通知", ...]` | App 可自行前置「全部」 |
| GET | `/api/notice/listNotice` | 是 | Query `projectId?`, `tenderId?`, `type?`, `proType?`, `pageNum?`, `pageSize?` | 分页：`{id, num, projectName, tenderName, type, proTypeName, content, fileNameList}` | `proType` 为代码新增可选参数 |
| POST | `/api/notice/delete` | 是 | JSON `{id}` | `null` | 删除通知单 |
| GET | `/file/download` | **免** | Query `fileName` | 二进制流 | `Content-Disposition: inline`，可直接拼 URL 显示图片 |

### 2.8 现场影音 `/api/video`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/video/listVideoData` | 是 | Query `date?`, `type?`, `pageNum?`, `pageSize?` | 分页：`{id, gmtCreate, title, type, remark, fileNameList}` | 全局数据，不挂项目 |
| POST | `/api/video/add` | 是 | multipart：多个 `files` + `title`, `type?`, `remark?` | `null` | 新增现场影音 |
| POST | `/api/video/delete` | 是 | JSON `{id}` | `null` | 删除 |

### 2.9 标段资料 `/api/tenderData`

| 方法 | 路径 | 鉴权 | 入参 | data | 备注 |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/tenderData/listTenderData` | 是 | Query `date?`, `projectId?`, `tenderId?`, `type?`, `pageNum?`, `pageSize?` | 分页：`{id, gmtCreate, title, type, remark, projectName, tenderName, fileNameList}` | 列表 |
| POST | `/api/tenderData/add` | 是 | multipart：多个 `files` + `title`, `projectId`, `tenderId`, `type?`, `remark?` | `null` | 新增资料 |
| POST | `/api/tenderData/delete` | 是 | JSON `{id}` | `null` | 删除资料 |

---

## 三、代码与文档的差异 / 易踩坑

1. **`/api/notice/listNotice` 多了 `proType` 查询参数**：Controller 源码有 `@RequestParam(required = false) String proType`，`docs/api-contract.md` 未列出。App 可按工程量类型过滤时使用。
2. **`/api/projectType/uploadPositionIcon` 只有 `files` 和 `proTypeId` 必传**：`projectId`、`tenderId`、`typeName`、`type` 在代码里都是 `required = false`；但若传了 `projectId`/`tenderId`，必须与 `proTypeId` 所属工程量匹配，否则报「项目区与工程量不匹配」。
3. **鉴权失败是 HTTP 200 + `errorCode: "401"`**：`AuthInterceptor` 显式 `response.setStatus(200)`，App 的网络层要按业务码拦截并跳登录。
4. **`/api/project/getBackendProjectIndex` 的 projectId/tenderId 在代码里是可选**：契约文档写「改为必传」，实际由 `ScopeFilter` 回填/校验；建议 App 始终显式传 `projectId`。
5. **进度保存的 `totalNum` 不生效**：服务端只累加 `dayNum` 并校验不超过 100，不要把它当覆盖值。
6. **CORS 默认只放行 `http://localhost:5173`**：原生 App 不受影响；若用 WebView/浏览器调试，需要服务端配置 `CORS_ORIGINS`。
7. **文件下载地址不带 token**：`fileName` 来自列表响应的 `fileNameList` 等字段，拼接为 `${BASE_URL}/file/download?fileName=${fileName}` 即可。
8. **上传字段名必须是 `files`**：不是 `files[]`，也不是 `file1..fileN`。

---

## 四、App 接入流程建议

1. 启动时检查本地 token；没有则展示登录页，调用 `POST /api/user/login`。
2. 保存 `data.token`、`roleId`、`projectId`、`tenderId`，用于数据范围判断和下拉默认值。
3. 统一网络拦截器：
   - 所有 `/api/**` 请求加 `token` 头；
   - 响应 `errorCode == "401"` 时清除本地 token 并跳登录；
   - `errorCode != "0"` 时把 `message` 展示给用户。
4. 首页/业务页按以下顺序拉数据：
   - `GET /api/project/getProjectList` → 项目区
   - `GET /api/tender/getTendersList?projectId=` → 标段
   - `GET /api/projectType/getByTenderId?tenderId=` → 工程量
   - `GET /api/progress/getProcessItems?type=` → 进度项字典
5. 需要显示图片/附件时，直接用 `/file/download?fileName=` 拼 URL；上传用 multipart，重复添加 `files` 部件。
6. 退出登录或切换账号时清空本地缓存的业务列表，避免跨账号数据串用。
