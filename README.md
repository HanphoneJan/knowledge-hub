# Knowledge Hub

**自托管的个人 / 团队知识库与 RAG 助手**：上传文档、聊天记录、照片 → 解析、切分、嵌入、四路索引
（向量 / BM25 / 子串 / 视觉）→ 带原文出处与定位的问答和检索，并对外提供 MCP 与 A2A 接口。

- **引用可核验**：答案里的角标可打开原文页图与命中框；默认生成层是抽取式，配置外部 LLM 后才会外传原文。
- **可运维**：单机三进程（API :8010、worker、视觉服务 :8020），带任务队列、进度、索引对账、备份与恢复演练。
- **多租户与数据环境**：API Key 驱动可见性；知识库与会话区分 `production`（默认）/ `test` 数据环境，
  请求头 `X-PKH-Env` 隔离，超管默认只搜自己的私有库与共享/公共库。
- **登录**：本地账号密码与 hanphone-blog OIDC 登录；超管可管理用户与全局外部 LLM 配置。

| | |
|---|---|
| 接口契约 | `docs/DESIGN-API.md`：86 个端点声明 / 85 实现 / 1 明确不做 |
| 测试 | pytest **1358** 项 · 前端 vitest **320** 项 |
| 技术栈 | FastAPI · PostgreSQL(pgvector) · Qdrant · React 19 + Vite 7 + Tailwind v4 |

## 架构

```text
前端（React SPA，由 API 托管）
        │ REST + SSE（Bearer API Key + X-PKH-Env）
        ▼
API 进程 :8010 ──► PostgreSQL（事实来源） + Qdrant（dense / sparse / visual）
        │                ▲
        ├── worker ───────┘  摄取、清理、重建、回收站等异步任务
        └── visual_service :8020  常驻 colSmol，仅做视觉编码（可关闭）
```

- 租户过滤唯一入口：`services/common/auth.py`；检索实现唯一：`services/retrieval/`。
- 数据环境：`knowledge_bases.env` / `chat_sessions.env`（默认 `production`）；
  测试与评测客户端显式携带 `X-PKH-Env: test`。
- 默认生成层为抽取式；`llm_settings` 配置外部 OpenAI 兼容网关后启用 `openai_compat`，
  失败时降级为抽取式并在响应/历史里保留 `degraded` 原因。

## 快速开始

```bash
# 基础设施：PostgreSQL + Qdrant
docker compose -f deploy/docker-compose.yml up -d

# 三个应用进程：API :8010 · worker · 视觉服务 :8020
bash deploy/dev.sh start
bash deploy/dev.sh restart     # 改过后端代码后执行
bash deploy/dev.sh stop

# 视觉服务也可单独管理
bash deploy/visual.sh start    # 也可 stop / restart / status / logs

# 健康检查与前端构建
curl -s --noproxy '*' http://127.0.0.1:8010/health
cd web && npm install && npm run build   # 构建产物由 API 在 / 托管
```

- 界面：<http://127.0.0.1:8010>
- 新建账号：`uv run python -m services.api.scripts.create_user`（默认关闭自助注册；实现见 `services/api/scripts/create_user.py`）
- 示例/巡检数据：`uv run python deploy/seed_photos.py`、`uv run python deploy/monitor.py`
- 备份与恢复：`bash deploy/backup.sh`、`bash deploy/restore.sh`

更多部署、巡检、视觉服务与数据清理脚本见 `deploy/README.md`。

## 验收

```bash
uv run pytest                         # 1358 项（需要本地 PG / Qdrant / 模型缓存；离线加载）
uv run python eval/contract_check.py  # 契约覆盖率 85/86
uv run python eval/api_1b_check.py    # 认证 / 权限 / 工作区验收
uv run python eval/api_1c_check.py    # 摄取 / 检索验收
uv run python eval/api_1d_check.py    # 问答 / 多渠道验收
cd web && npm test && npm run build   # 320 项
bash deploy/ci.sh                     # CI 门禁：前端 + 契约 + 免基础设施单测
```

## 目录

```text
services/
  api/            FastAPI 入口与 routers
  common/         模型、认证/环境过滤、任务队列、存储、对账
  ingest/         解析、切分策略、校验、隐私归属判定
  retrieval/      dense / sparse / trgm / visual 四路检索、融合、路由、问答
  visual_service/ 视觉编码服务（colSmol）
  worker/         后台任务处理器
  mcp/            MCP 工具
web/              React 前端（开发约定见 web/README.md）
docs/             接口契约 DESIGN-API.md
deploy/           启停、巡检、备份、清理脚本（见 deploy/README.md）
eval/             三套验收脚本与检索评测
tests/            pytest 测试
```

## 已知边界

- 默认不做归纳（抽取式仅摘录原文）；需要归纳必须显式配置外部 LLM，届时检索到的原文会离开本机。
- 视觉服务只做编码且只绑定本机，不参与租户鉴权；停掉后检索仍返回 200，视觉腿标记 `skipped`。
- 表格结构化覆盖 PDF / CSV / XLSX；DOCX / HTML / PPTX 表格仍按纯文本处理。
- OCR 不接入 tesseract，扫描件通过视觉检索路径处理。
- 对象存储未接入，当前使用本地盘保存 blobs；备份/恢复脚本负责对账。

## 许可

项目代码采用 [MIT](./LICENSE)。前端部分组件的第三方出处与许可见
`web/THIRD-PARTY-NOTICES.md` 与 `web/THIRD-PARTY-LICENSES/Apache-2.0.txt`。
