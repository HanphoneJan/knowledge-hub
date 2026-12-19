# AGENTS.md

本文件是给 coding agent 的项目工作说明。修改代码前先读本文件与 `spce.md`；
接口细节以 `docs/DESIGN-API.md` 为准，前端约定见 `web/README.md`，运维脚本见 `deploy/README.md`。

## 项目概览

Knowledge Hub 是自托管的个人/团队知识库与 RAG 助手：

- 后端：Python 3.13 / FastAPI / SQLAlchemy(async + sync) / PostgreSQL(pgvector) / Qdrant。
- 前端：React 19 / Vite 7 / TypeScript / Tailwind CSS v4，构建产物在 `web/dist`，由 API 托管。
- 进程：API（`:8010`）、worker（异步任务）、视觉服务（`:8020`，常驻 colSmol，只做视觉编码）。
- 入口：`services/api/main.py`、`services/worker/main.py`、`services/visual_service/main.py`。

## 常用命令

```bash
# 后端改动后必须重启（会同时起停 worker 与视觉服务）
bash deploy/dev.sh restart          # 子命令只有 start / restart / stop
bash deploy/visual.sh status        # 视觉服务单独管理：start|stop|restart|status|logs

# 测试与校验
uv run pytest -q                    # 全量测试（本地 PG/Qdrant/模型缓存；离线）
uv run pytest tests/test_data_env.py -q
uv run python eval/contract_check.py   # 契约覆盖率应为 85/86
uv run alembic check                # 模型与迁移不许漂移
uv run alembic upgrade head         # 应用迁移

# 前端（修改前端后必须构建，dev.sh 不会替你构建）
cd web && npm run typecheck && npm test && npm run build
```

- 测试与模型加载遵守离线：`HF_HUB_OFFLINE=1` / `TRANSFORMERS_OFFLINE=1`（`tests/conftest.py` 与 `deploy/dev.sh` 已设）。
- 新增/修改测试后，同步 `README.md` 里的 pytest 收集数（`tests/test_docs_pointers.py` 会校验）。
  README 里提到的路径与 `deploy/dev.sh` 子命令也必须真实存在。

## 不可违反的架构约定

1. **租户与数据环境过滤只有一个入口**：`services/common/auth.py`。
   相关函数：`load_user_context`、`visible_kb_clause`、`writable_kb_clause`、
   `build_qdrant_filter`、`build_kb_scope_sql`、`can_write_kb`。
   不要在路由或检索模块里重新拼一套可见性/环境条件。
2. **检索实现只有一份**：`services/retrieval/`。HTTP、MCP、A2A 共用，不要在路由里写检索逻辑。
3. **fail-closed**：无权限与不存在返回同一错误语义（KB 用 `KB_NOT_FOUND`/403）。
4. **API Key 是唯一租户来源**：请求体不接受 `user_id` 或角色字段。
5. **数据环境**：`X-PKH-Env` 取 `production`（缺省）/ `test`，非法值 400。
   知识库与会话都按 `env` 隔离，超管也只在当前环境内越权。
   测试、评测、脚本客户端必须显式带 `X-PKH-Env: test`，避免污染生产数据。
6. **超管默认检索范围**：自己的私有库 + 共享/公共库（`UserContext.default_kb_ids`）；
   他人私有库只有在请求显式传 `kb_ids` 时才参与检索。
7. **模型变更必须同步迁移**：改 `services/common/models.py` 后新增 Alembic 迁移，
   运行 `uv run alembic check` 确认无漂移。新增 KB/会话类数据时考虑 `env`。
8. **自动与真实数据**：`data/`、`reports/`、`eval/_qset.py`、`eval/_local_data.py`、
   `tests/_real_data_denylist.txt` 等只存在本地，不得提交到 git。

## 数据与关键模块

- `services/common/auth.py`：权限/数据环境/默认范围。
- `services/common/models.py`：SQLAlchemy 模型；迁移在 `migrations/versions/`。
- `services/common/deps.py`：FastAPI 依赖，解析 Bearer 与 `X-PKH-Env`。
- `services/retrieval/`：四路召回（dense / sparse / trgm / visual）、RRF、路由、精排、问答生成、
  证据质量、查询改写；`ask.py` 负责持久化会话与生成降级状态。
- `services/ingest/`：解析、切分策略、校验、隐私归属判定、purge。
- `services/worker/handlers/__init__.py`：任务处理（ingest/cleanup/reindex 等）。
- `services/visual_service/main.py`：视觉编码进程，不访问数据库，不做鉴权（只绑定本机）。
- `web/src/app/dataEnv.ts`、`web/src/lib/api.ts`、`web/src/lib/sse.ts`：前端环境状态与统一请求头。

## 必须注意的坑

- **重启**：只 kill 进程组 leader 可能留下旧 worker；改后端后用 `deploy/dev.sh restart`。
- **异步测试 loop**：模块级 event loop 与 asyncpg 连接池绑定；跨模块异步测试前必要时 `dispose_engines()`。
- **BM25 统计**：硬删用户/文档/知识库会让 `corpus_stats.n_docs` 与 `terms.df` 漂移；
  清理后必须运行重建（例如 `services.worker.handlers.handle_reindex` / `eval/_reset.rebuild_bm25`）。
- **降级可见**：外部 LLM 失败降级为抽取式时，`done.generator="extractive"`、`done.degraded` 为原因，
  并写入 `chat_messages.generator/degraded`；前端需展示而不是静默。
- **视觉服务**：不可用时检索仍须返回 200，视觉腿标记 `skipped` 并给出原因。
- **文档数字**：README 的 pytest 项数与实际 `pytest --collect-only` 一致；改端点先改 `docs/DESIGN-API.md`。

## 完成下列改动后的检查清单

1. 新增/修改端点 → 更新 `docs/DESIGN-API.md`，跑 `uv run python eval/contract_check.py`。
2. 改模型 → 迁移 + `uv run alembic check`。
3. 改后端 → `bash deploy/dev.sh restart`，再跑相关测试与 `uv run pytest`。
4. 改前端 → `cd web && npm run typecheck && npm test && npm run build`。
5. 资源/文档变化后同步 `README.md`、`spce.md`（如影响规格）、`web/README.md`、`deploy/README.md`。
