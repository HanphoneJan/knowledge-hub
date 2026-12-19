# API 契约

> 本文件是端点的**唯一声明来源**；`eval/contract_check.py` 解析全部 `docs/DESIGN-API*.md`
> 的 `METHOD /path` 声明并与 FastAPI 实现比对。改端点先改这里。

## 0. 通用约定

```text
Base URL:  http://127.0.0.1:8010/api/v1       （deploy/dev.sh 默认端口，PKH_API_PORT 可覆盖）
鉴权:      Authorization: Bearer <api_key>     （每用户一把，管理端另有超管角色）
数据环境:  X-PKH-Env: production | test         （可选；缺省 production；非法值 400）
```

- **数据环境**：`knowledge_bases.env` 与 `chat_sessions.env` 默认 `production`。
  所有查询/写入按请求头环境隔离；过滤统一在 `services/common/auth.py` 的可见性入口完成，
  超管也只在当前环境内生效。`X-PKH-Env: test` 用于测试/评测数据。
- **错误响应**：`{"error":{"code","message","detail","request_id"}}`。
  无权限与不存在统一返回同一个错误码（fail-closed）：KB `KB_NOT_FOUND` / 403，
  文档 `DOC_NOT_FOUND` / 404，认证失败 `INVALID_TOKEN` / 401，参数错 `INVALID_REQUEST` / 400。
- **分页**：`page`（默认 1）、`page_size`（默认 20，上限 100）；列表端点可返回
  `{"items":[...],"total","page","page_size"}` 或裸数组（历史端点）。
- **时间**：ISO 8601 带时区。

### 0.1 `PATCH /kb/{id}` 可改字段

| 字段 | 语义 |
|---|---|
| `name` / `description` | 基本信息 |
| `visibility` | `private` / `workspace` / `global` |
| `generate_image_desc` | 是否生成图片描述（默认关） |
| `pii_mask` | 运行时 PII 掩码开关（默认关，只对之后摄取的文档生效） |
| `chunk_size` / `chunk_overlap` / `chunk_strategy` | 分块参数与策略（默认 `recursive`）；改后需重新解析文档才生效 |
| `rerank_model` | 每库精排模型；`null` / `""` 表示不启用，不回退全局默认 |

### 0.2 文档格式白名单

| 规则 | 值 |
|---|---|
| 大小 | 单文件 ≤ 50MB；单次上传 ≤ 20 个文件 |
| 白名单内容 | `.pdf` `.md` `.markdown` `.txt` `.csv` `.json` `.html` `.htm` `.docx` `.xlsx` `.pptx` ＋ 图片 `.jpg` `.jpeg` `.png` `.webp` `.bmp` `.tiff` |
| 拒绝 | 扩展名不在白名单 → 415；空文件/加密等 → 422 或识别后走扫描件路径 |

## 1. 认证与账号

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
GET    /api/v1/auth/oidc/status
GET    /api/v1/auth/oidc/login     → 302 到 OIDC 授权页
GET    /api/v1/auth/oidc/callback  → 校验 state/PKCE 换 token → 取用户信息 → 建号/按邮箱关联
POST   /api/v1/auth/oidc/exchange  {"code":"..."} → LoginResp（API Key 只在响应明文出现一次）
GET    /api/v1/auth/keys           → 列表（不含明文）
POST   /api/v1/auth/keys           {"name":"Cursor"} → 新建，返回明文一次
DELETE /api/v1/auth/keys/{id}      → 吊销
GET    /api/v1/auth/me             → 当前用户
PATCH  /api/v1/auth/me             → 改显示名/昵称/邮箱/密码
```

- `ALLOW_REGISTER=false` 是默认部署值；关闭后仅本机来源仍可注册，其余走 CLI 或超管端点。
- 登录/OIDC 成功返回 `LoginResp = {user, api_key, key_prefix}`；`api_key` 明文不再返回。
- `users.role`：`user` / `superadmin`；`nickname` 全局唯一，可作为登录名。

## 2. 工作区与成员

```http
GET    /api/v1/workspaces
POST   /api/v1/workspaces                  {"name":"...","description":"..."}
GET    /api/v1/workspaces/{id}
PATCH  /api/v1/workspaces/{id}
DELETE /api/v1/workspaces/{id}             → 软删除（30 天内可恢复）
POST   /api/v1/workspaces/{id}/restore     → 撤销软删除（仅 owner）
GET    /api/v1/workspaces/trash            → 回收站列表（裸数组，仅 owner）
POST   /api/v1/workspaces/{id}/members     {"email":"x@y.com","role":"member"}
GET    /api/v1/workspaces/{id}/members
DELETE /api/v1/workspaces/{id}/members/{user_id}
POST   /api/v1/workspaces/{id}/invites     {"ttl_days":7,"max_uses":1}
GET    /api/v1/workspaces/{id}/invites
DELETE /api/v1/workspaces/{id}/invites/{invite_id}
POST   /api/v1/invites/redeem              {"code":"ABCD2345"}
GET  /api/v1/workspaces/{id}/stats          工作区统计（KB/文档/chunk/磁盘）
```

- 工作区角色：`owner` / `member`；删除工作区只软删工作区本身，不级联删除其下 KB。
- `GET /api/v1/workspaces/{id}/stats` 返回工作区统计（KB/文档/chunk/磁盘）：
  `sum_doc_size_bytes` 是当前文档大小合计，`blob_disk_bytes` 是包含派生预览/缩略图的磁盘占用；
  统计不按可见性过滤（owner 的磁盘账）。

## 3. 知识库

```http
GET    /api/v1/kb?workspace_id=1&visibility=private&page=1
POST   /api/v1/kb
GET    /api/v1/kb/{id}                  → 含统计 {doc_count, chunk_count, size_bytes, stale_strategy_docs}
PATCH  /api/v1/kb/{id}                  → 字段见 §0.1
DELETE /api/v1/kb/{id}                  → 软删除（其下文档一并进回收站）
POST   /api/v1/kb/{id}/restore          → 撤销软删除，连带恢复那次删掉的文档
GET    /api/v1/kb/trash                 → 回收站列表（裸数组 KbOut，按删除时间倒序）
GET    /api/v1/kb/{id}/pii              → PII 检出报告
```

- 创建/返回字段：`name`、`description`、`visibility`、`env`、`source_kind`（`file`/`chat`/`photo`）、
  `chunk_strategy`、`chunk_size`、`chunk_overlap`、`pii_mask`、`rerank_model`、`generate_image_desc`。
- `GET /kb` 列表项是 `KbListItem`（含 `doc_count`、`chunk_count`、`default_included`）；
  `default_included` 标记该库是否在「全部库」默认检索范围内。
- 默认检索范围：自己的 private + 共享（workspace/global）在当前环境内的库；
  超管默认也不包含他人 private 库，选中他人私有库需显式传 `kb_ids`。

## 4. 文档、上传与回收站

```http
POST /api/v1/kb/{kb_id}/documents            multipart files；单请求 ≤20 个、每个 ≤50MB
GET /api/v1/kb/{kb_id}/documents?status=ready&page=1&page_size=50
GET /api/v1/documents/{doc_id}
GET /api/v1/documents/{doc_id}/chunks?page=1&page_size=100
POST   /api/v1/documents/{doc_id}/reparse    重跑解析
POST   /api/v1/documents/{doc_id}/retry      失败后重试
DELETE /api/v1/documents/{doc_id}            进回收站（30 天）
POST   /api/v1/documents/{doc_id}/restore    从回收站恢复
GET    /api/v1/kb/{kb_id}/trash              回收站列表（裸数组 DocumentOut，带 deleted_at）
DELETE /api/v1/trash?kb_id=&dry_run=         清空回收站（唯一不可撤销入口；先 dry_run 预览）
GET /api/v1/documents/{doc_id}/preview?page=1&chunk_index=7&width=1200
GET /api/v1/documents/{doc_id}/pages/{page_no}?width=1200
GET /api/v1/documents/{doc_id}/thumbs/{page_no}
```

- 上传返回 202 与 pending 文档；异步摄取由 worker 完成，进度来自 `GET /jobs`。
- 页图/预览/缩略图端点要求 Bearer，前端用 fetch → blob URL。
- 文档状态：`pending`/`parsing`/`chunking`/`embedding`/`ready`/`failed`。

## 5. 检索与问答

```http
POST /api/v1/kb/{kb_id}/ask                     SSE：sources → delta* → done
POST /api/v1/ask                                SSE（跨库；kb_ids=null 用默认范围）
GET  /api/v1/kb/{kb_id}/ask/preview?q=...&top_k=8   只检索不生成
POST /api/v1/kb/{kb_id}/search
POST /api/v1/search                             跨库检索
POST /api/v1/kb/{kb_id}/search/debug            四路召回 + RRF 过程
```

- `AskReq`：`question`、`session_id`、`top_k`、`stream`；`CrossAskReq` 另有 `kb_ids`（`null`=默认范围）。
- `sources[]` 每条含 `idx`、`kind`（`text`/`page`/`image`）、`score`、`title`、`doc_id`、`chunk_index`、
  `text`、`locations`、`thumb_url`、`kb_id`、`kb_name`、`owner_name`。
- `done` 帧含 `citations`、`elapsed_ms`、`retrieval_ms`、`generator`、`degraded`、`dangling_citations`、
  `session_id`、`history_turns`、`quality`、`legs`。外部生成器失败降级为抽取式时 `generator="extractive"`、
  `degraded` 为原因；二者随 `chat_messages` 持久化。
- 检索四路：dense（bge-small-zh）+ BM25（sparse）+ trgm + visual，RRF 融合；任一路不可用时
  `legs.<leg>.skipped` 如实返回原因，接口仍 200。
- `SearchReq` 支持 `mode`、`top_k`、`page`、`include_debug`、`rewrite`、`updated_after`、`updated_before`。

## 6. 时间线与照片

```http
GET /api/v1/kb/{kb_id}/timeline?month=2025-02
GET /api/v1/kb/{kb_id}/timeline?date=2025-02-14
GET /api/v1/kb/{kb_id}/timeline/anniversaries?limit=20
GET /api/v1/kb/{kb_id}/timeline/milestones?limit=20
GET /api/v1/kb/{kb_id}/photos?page=1&date=2025-01-01
```

- 仅 `source_kind` 为 `chat` 或 `photo` 的库有内容，其余返回 400。

## 7. 会话

```http
GET    /api/v1/sessions?kb_id=&page=1
POST   /api/v1/sessions                      {"title":"…","kb_ids":[1,2]}
GET    /api/v1/kb/{kb_id}/sessions?page=1
POST   /api/v1/kb/{kb_id}/sessions           {"title":"…"}
GET    /api/v1/sessions/{session_id}         含消息历史（含 generator/degraded）
PATCH  /api/v1/sessions/{session_id}         {"title":"新标题"}
DELETE /api/v1/sessions/{session_id}
```

- 会话是个人私产，仅本人可见；会话带 `env`，跨环境不可见/不可续问。

## 8. 导入与任务

```http
POST /api/v1/kb/import/chat
POST /api/v1/kb/{kb_id}/import/dir
GET  /api/v1/kb/import/roots
GET  /api/v1/jobs?kb_id=88&status=running&kind=ingest&doc_id=501&page=1&page_size=20
GET  /api/v1/jobs/{id}
POST /api/v1/jobs/{id}/retry     → ❌ **明确不做**（不是待办）—— 重试文档用 POST /documents/{doc_id}/retry
```

- `POST /kb/import/chat` 读服务端白名单根目录下的聊天 JSONL，每 50 条切一个文档（异步任务）。
- 任务状态：`pending`/`running`/`done`/`failed`/`cancelled`；进度来自 `jobs.progress`（无任务行不显示进度条）。

## 9. MCP 与 A2A

```http
POST /mcp                        MCP Streamable HTTP（无状态，不实现 Mcp-Session-Id）
GET  /mcp                        能力自述（人工排查）
GET  /.well-known/agent-card.json   Agent Card
POST /a2a/tasks                    委派任务
```

- MCP 工具：`list_kb`、`search_kb`、`ask_kb`、`get_document`；与 HTTP 共用同一检索/问答内核。
- A2A skills：`answer`、`research`；同样只读当前用户权限与数据环境。

## 10. 运维与管理

```http
GET  /                                      前端静态页（web/dist，存在时托管）
GET  /health                                免鉴权存活探针 {status,db,qdrant,worker,models,queue,available_legs,index_models}
GET  /api/v1/health                         鉴权版同一份 HealthResp（含模型/队列/腿状态）
GET  /api/v1/audit?workspace_id=&user_id=&action=&date_from=&date_to=
POST /api/v1/admin/reindex?kb_id=&swap=      入队重建索引；swap=true 为蓝绿重建（仅超管）
GET  /api/v1/admin/consistency?kb_id=        PG vs Qdrant 对账明细
GET  /api/v1/admin/llm                       读外部 LLM 配置（API Key 只回掩码）
PUT  /api/v1/admin/llm                       写外部 LLM 配置
POST /api/v1/admin/llm/test                  用当前配置试发一次请求
GET  /api/v1/admin/users                     列出全部用户（超管）
POST /api/v1/admin/users                     建号（超管）
PATCH /api/v1/admin/users/{id}               改角色/状态/昵称（超管）
```

- 超管管理端点要求 `users.role = superadmin`；`/admin/consistency` 与 `deploy/monitor.py` 共用对账口径。
