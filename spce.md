# Knowledge Hub 规格说明

> 本文描述系统当前应满足的产品与系统规格；接口字段以 `docs/DESIGN-API.md` 为准，
> 实现与开发约定见 `AGENTS.md`、`web/README.md`、`deploy/README.md`。

## 1. 定位与边界

Knowledge Hub 是单机可自部署的个人/团队知识库与 RAG 助手：

- 支持文档、聊天记录、照片三类数据源；上传后异步解析、切分、嵌入并建立检索索引。
- 提供带原文引用与定位信息的检索和问答，并对外提供 MCP（AI 客户端工具）与 A2A（Agent 任务）接口。
- 默认生成层为抽取式，不外传原文；配置外部 OpenAI 兼容网关后启用外部生成。
- 不内建 OCR（扫描件走视觉检索）、不接入对象存储、不做多机分布式部署。
- 依赖单组 PostgreSQL(pgvector) 与 Qdrant；前端由 API 进程托管。

## 2. 角色、认证与数据环境

### 2.1 身份与权限

- 用户通过邮箱/密码登录，或通过 hanphone-blog OIDC 登录；登录成功返回一棵每用户 API Key。
- API Key 是唯一租户来源，请求体不得携带 `user_id` / 角色；角色只有 `user` 与 `superadmin`。
- 超级管理员可管理全部用户、全局外部 LLM 配置，并越过三档可见性查看当前环境内容。
- 无权限与资源不存在返回同一错误语义（KB 为 `KB_NOT_FOUND`/403），不得泄露存在性。
- 同一客户端登录失败与注册有限流；`ALLOW_REGISTER=false` 时关闭自助注册（本机调试来源除外）。

### 2.2 数据环境

- 环境取值：`production`（缺省）与 `test`；请求头 `X-PKH-Env` 选择，非法值返回 400。
- 知识库（`knowledge_bases.env`）与会话（`chat_sessions.env`）归属单一环境；
  文档、chunk、任务等继承所属知识库环境。
- 生产与测试数据相互不可见、不可检索、不可写入；超管同样只在当前环境内生效。
- 前端仅超管显示环境切换，默认生产；测试环境顶部展示常驻横幅；切换时重置范围与缓存。
- 测试、评测、验收脚本必须显式使用 `X-PKH-Env: test`。

### 2.3 知识库可见性

| visibility | 可读 | 可写 |
|---|---|---|
| `private` | 仅创建者 | 仅创建者 |
| `workspace` | 该工作区成员（或创建者） | 仅该工作区成员 |
| `global` | 所有用户 | 所有用户 |

- 默认检索范围为当前环境内「自己的私有库 + 所在工作区/全局库」。
- 超管默认检索范围同样不包括他人私有库；要检索他人私有库必须在请求中显式传 `kb_ids`。

## 3. 数据模型

- 用户与 API Key：`users`、`api_keys`（只存哈希，明文仅登录时返回一次）。
- 工作区：`workspaces`、`workspace_members`、`workspace_invites`。
- 知识库与文档：`knowledge_bases`、`documents`、`chunks`（含 `locations` 坐标、`kind`、`table_json`、`parent_text`）。
- 会话：`chat_sessions`、`chat_messages`（含 `citations`、`generator`、`degraded`）。
- 任务与审计：`jobs`、`audit_log`。
- 存储与检索元数据：`blobs`、`terms`、`corpus_stats`、`index_models`、`chat_day_stats`。
- 外部 LLM 配置：`llm_settings`（全局单例；API Key 仅库内保存、读接口只回掩码）。

## 4. 功能规格

### 4.1 工作区与知识库

- 用户可创建/重命名/软删工作区，邀请或添加成员，生成/撤销邀请码。
- 知识库可配置名称、描述、可见性、数据环境（创建时请求环境）、数据源类型
  （`file`/`chat`/`photo`）、切分参数与策略、PII 掩码、每库精排模型、图片描述开关。
- 删知识库/文档/工作区为软删除，30 天内可恢复；恢复知识库会连带恢复当时删除的文档。
- 清空回收站（`DELETE /trash`）是唯一不可撤销入口，必须先 `dry_run` 预览。

### 4.2 文档摄取与处理

- 格式白名单：`.pdf` `.md` `.markdown` `.txt` `.csv` `.json` `.html` `.htm` `.docx` `.xlsx` `.pptx`
  及图片 `.jpg` `.jpeg` `.png` `.webp` `.bmp` `.tiff`；非白名单 415，空文件 422。
- 单文件 ≤ 50MB，单次上传 ≤ 20 个文件；上传返回 pending 文档并异步入队。
- 任务进度唯一来源为 `jobs.progress`；没有任务记录则不显示进度。
- 文档状态：`pending` / `parsing` / `chunking` / `embedding` / `ready` / `failed`。
- 切分策略：`fixed`、`recursive`（默认）、`semantic`、`parent_child`、`late`、`contextual`；
  改切分/分块参数只对之后重新解析的文档生效，需用户触发重新解析。
- 表格除 Markdown 文本外生成结构化 `table_json` 与规则描述（PDF/CSV/XLSX）；
  DOCX/HTML/PPTX 表格按纯文本处理。
- PII 掩码按库开关，默认关闭；开启后只影响之后摄取的索引文本，原件仍可查看。

### 4.3 检索与问答

- 检索四路：dense（bge-small-zh）、BM25 sparse、Postgres trgm、视觉（colSmol 多向量）；
  使用 RRF 融合，支持查询路由、精排与查询改写开关。
- 任一路不可用不影响整体：接口返回 200，对应腿在 `skipped` 中如实说明原因。
- 回答默认使用抽取式生成；配置外部 LLM 后走 `openai_compat`。
  外部生成失败（超时、401、5xx 等）自动降级为抽取式，`done.generator="extractive"`、
  `done.degraded` 给出原因，并持久化到历史消息，前端必须展示降级提示。
- 证据不足（`quality.level="none"`）时外部模型路径直接拒答，不调用 LLM。
- 相同长正文证据跨文档/跨库去重；来源携带 `kb_id`/`kb_name`/`owner_name` 归属信息。
- 问答使用 SSE：帧序 `sources → delta* → done`；`sources` 必须最先返回。
- 证据坐标归一化到 0–1，前端可还原页图高亮框；`kind` 分为文本/页/图片。
- 会话支持多轮上下文窗口，会话为个人私产且按环境隔离；续问沿用会话范围。

### 4.4 时间线、照片与导入

- `chat`/`photo` 知识库提供时间线（月/日/纪念日/里程碑）与照片墙接口，其他库返回 400。
- 聊天记录导入从服务端白名单根目录读取 JSONL，按配置条数切分为文档并异步摄取。
- 支持目录导入；导入根目录由服务端白名单控制。

### 4.5 对外接口

- MCP（`POST /mcp`）提供 `list_kb`、`search_kb`、`ask_kb`、`get_document`；
  无状态 Streamable HTTP，鉴权与权限徽选同 HTTP API。
- A2A 提供 `answer`、`research` skills 与 `agent-card.json`，共用同一检索与问答内核。
- HTTP API 契约声明 86 个端点：85 个已实现，`POST /api/v1/jobs/{id}/retry` 明确不做。

### 4.6 运维与安全

- 健康接口 `/health`（免鉴权）与 `/api/v1/health`（鉴权）报告数据库、Qdrant、worker、队列与可用检索腿。
- 管理端点支持重建索引（可蓝绿别名切换）、PG/Qdrant 对账、全局外部 LLM 配置与用户管理。
- 审计日志记录检索、问答、MCP 调用等关键操作。
- 视觉服务只编码、不访问数据库、只绑定 `127.0.0.1`；可配置关闭。
- 前端运行时零 CDN、零 Web Font；页面截图只使用合成演示数据。
- 备份覆盖 PostgreSQL 与 blobs；Qdrant 向量视为可重建派生数据；恢复需演练并逐表/逐 blob 对账。

## 5. 非功能要求与验收

- **安全**：租户与环境过滤只通过 `services/common/auth.py`；fail-closed；密钥不落明文日志或追踪文件。
- **可靠性**：外部依赖不可用须降级并可见；任务有明确终态；索引一致性可对账。
- **可验证**：`eval/contract_check.py` 维持 85/86；测试基线 pytest 收集 1358 项、前端 vitest 320 项；
  `alembic check` 无漂移；模型离线加载。
- **代码健康**：运行时单一实现（检索一份、视觉编码一份、部署脚本一份），不引入重复逻辑。
