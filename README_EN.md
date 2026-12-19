# Knowledge Hub

**Self-hosted personal / team knowledge base and RAG assistant.** Upload documents, chat logs and photos;
they are parsed, chunked, embedded and indexed across four retrieval legs (dense, BM25, substring, visual)
for citation-grounded search and Q&A, with MCP and A2A interfaces built on the same core.

- **Verifiable citations** — answer markers open the original page image with the matched region.
  The default generator is extractive; raw content leaves the machine only after an external LLM is configured.
- **Operable** — single-host three-process setup (API :8010, worker, visual service :8020) with job queue,
  per-document progress, index reconciliation, backup and restore checks.
- **Tenancy and data environments** — API-key derived visibility; knowledge bases and chat sessions carry
  `production` (default) / `test` environments isolated by the `X-PKH-Env` header. Superadmins by default only
  search their own private libraries plus shared/public ones.
- **Login** — local email/password and hanphone-blog OIDC; superadmins manage users and the global LLM config.

| | |
|---|---|
| API contract | `docs/DESIGN-API.md` — 86 endpoints declared / 85 implemented / 1 deliberately not implemented |
| Tests | pytest **1358** · frontend vitest **320** |
| Stack | FastAPI · PostgreSQL(pgvector) · Qdrant · React 19 + Vite 7 + Tailwind v4 |

## Architecture

```text
React SPA (served by API)
        │ REST + SSE (Bearer API key + X-PKH-Env)
        ▼
API :8010 ──► PostgreSQL (source of truth) + Qdrant (dense / sparse / visual)
        │                ▲
        ├── worker ───────┘  ingest, cleanup, reindex, trash jobs
        └── visual_service :8020  persistent colSmol encoder (optional)
```

- Tenant filtering has a single entry (`services/common/auth.py`); retrieval has a single implementation
  (`services/retrieval/`).
- The default generator is extractive. Configuring an OpenAI-compatible gateway enables `openai_compat`;
  failures fall back to extractive and keep the `degraded` reason in the response and chat history.

## Quick start

```bash
docker compose -f deploy/docker-compose.yml up -d     # PostgreSQL + Qdrant
bash deploy/dev.sh start                              # API :8010 + worker + visual :8020
bash deploy/dev.sh restart                            # after backend changes
bash deploy/dev.sh stop
bash deploy/visual.sh start|stop|restart|status|logs  # visual service alone
curl -s --noproxy '*' http://127.0.0.1:8010/health
cd web && npm install && npm run build                # served by the API at /
```

- UI: <http://127.0.0.1:8010>
- Create a user: `uv run python -m services.api.scripts.create_user` (self-registration is off by default; source: `services/api/scripts/create_user.py`)
- Monitoring / backup: `uv run python deploy/monitor.py`, `bash deploy/backup.sh`, `bash deploy/restore.sh`

See `deploy/README.md` for deployment, monitoring and cleanup scripts.

## Verification and layout

```bash
uv run pytest                         # 1358 tests (local PG / Qdrant / cached models, offline)
uv run python eval/contract_check.py  # contract coverage 85/86
cd web && npm test && npm run build   # 320 frontend tests + build
bash deploy/ci.sh                     # infrastructure-free CI gate
```

Key directories: `services/` (backend processes and shared core), `web/` (React SPA, see `web/README.md`),
`docs/DESIGN-API.md` (API contract), `deploy/` (scripts, see `deploy/README.md`), `eval/` and `tests/`.

## Boundaries

- Extractive mode does not summarize; configuring an external LLM sends retrieved text off the machine.
- The visual service only encodes, binds to localhost, and is not an authorization boundary; when stopped,
  retrieval still returns 200 with the visual leg marked `skipped`.
- Table structure extraction covers PDF / CSV / XLSX; DOCX / HTML / PPTX tables remain plain text.
- No OCR engine; scanned documents go through the visual retrieval path.
- Object storage is not integrated; blobs live on local disk and are covered by backup/restore.

## License

Project code is MIT ([`LICENSE`](./LICENSE)). Third-party UI notices and Apache-2.0 text are in
`web/THIRD-PARTY-NOTICES.md` and `web/THIRD-PARTY-LICENSES/Apache-2.0.txt`.
