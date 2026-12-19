# deploy/ — 部署与运维

## 进程与端口

| 进程 | 端口 | 说明 |
|---|---|---|
| API（FastAPI） | `8010` | REST + SSE + MCP + A2A，并托管 `web/dist` |
| worker | — | 摄取、清理、重建、回收站等异步任务 |
| 视觉查询服务 | `8020` | 常驻 colSmol，只做视觉编码；仅绑定 `127.0.0.1` |
| PostgreSQL（pgvector） | `5432` | 事实来源 |
| Qdrant | `6333` | dense / sparse / visual 向量集合 |

```bash
docker compose -f deploy/docker-compose.yml up -d
bash deploy/dev.sh start      # API + worker + 视觉服务（子命令：start / restart / stop）
bash deploy/dev.sh restart    # 改后端代码后必须重启
bash deploy/visual.sh start   # 视觉服务单独管理：start / stop / restart / status / logs
cd web && npm run build       # 前端构建产物由 API 托管
```

三个进程必须通过脚本起停；直接 kill 可能留下旧 `worker` 子进程继续处理任务。日志在
`/tmp/pkh_api.log`、`/tmp/pkh_worker.log`、`/tmp/pkh_visual.log`。

## 巡检与备份

```bash
uv run python deploy/monitor.py    # 巡检项；退出码非 0 表示有不健康项
bash deploy/backup.sh              # 备份 PostgreSQL + blobs（Qdrant 可由重建恢复）
bash deploy/restore.sh --scratch data/backups/<时间戳>   # 恢复到临时库并对账
```

- 恢复演练会逐表核对行数并校验 blob 的 sha256；生产库覆盖恢复前必须先停 API 与 worker。
- 索引对账按 dense / sparse / visual 分腿检查；任一条腿不可用时检索会返回 `skipped` 而不是假装无命中。
- 蓝绿重建（可选）：`uv run python deploy/bootstrap_index_aliases.py --yes`，配置 `QDRANT_ALIASES=true` 后
  通过 `POST /api/v1/admin/reindex?swap=true` 切换别名。

## 数据环境与账号整理

- 请求头 `X-PKH-Env` 选择 `production`（默认）或 `test` 数据环境；知识库与会话按环境隔离。
- 存量测试账号/测试库清理脚本：`uv run python deploy/backfill_env.py`（dry-run，`--apply` 执行）
  给历史测试数据打 `test` 标签；`uv run python deploy/cleanup_users.py` 清理测试账号并合并账号数据。
- 视觉服务可关闭：在 `.env` 设置 `VISUAL_SERVICE_URL=`（留空）；此时视觉腿标记 `skipped`，检索照常。
- 巡检与照片评测账号依赖 `.env` 中的 `PKH_MONITOR_KEY` / `PKH_KEEPER_KEY`，不要删除对应系统账号。

## 对外访问

- 应用自带鉴权是 API Key；对外暴露 `8010` 时建议在反向代理/隧道再加一层访问控制。
- 默认 `ALLOW_REGISTER=false`；`8020`、`5432`、`6333` 不应暴露到公网。
