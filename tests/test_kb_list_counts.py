"""知识库列表的文档数 / 片段数聚合字段（GET /kb）。

列表卡片要显示「N 份文档 · M 个片段」，因此 `GET /kb` 返回 `KbListItem`
（继承 `KbOut`，多 `doc_count` / `chunk_count`），一次 GROUP BY 聚合；
口径必须与 `GET /kb/{id}` 一致：只算 `is_current` 且未软删的文档。
"""
from __future__ import annotations

import datetime as dt
import uuid
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def _pg_alive() -> bool:
    from sqlalchemy import text

    from services.common.db import sync_session_scope

    try:
        with sync_session_scope() as s:
            s.execute(text("SELECT 1"))
        return True
    except Exception:  # noqa: BLE001
        return False


pg = pytest.mark.skipif(not _pg_alive(), reason="Postgres 不在线")


def test_list_item_schema_and_endpoint_wiring():
    from services.common.schemas import KbDetail, KbListItem, KbOut

    assert issubclass(KbListItem, KbOut)
    assert {"doc_count", "chunk_count"} <= set(KbListItem.model_fields)
    # 详情字段不受影响
    assert issubclass(KbDetail, KbOut)

    src = (ROOT / "services" / "api" / "routers" / "kb.py").read_text(encoding="utf-8")
    assert "response_model=list[KbListItem]" in src, "GET /kb 的响应模型没有切到 KbListItem"
    assert "_kb_aggregate_counts(" in src, "列表端点没有做聚合查询"
    assert "doc_count=" in src and "chunk_count=" in src, "聚合结果没有塞进列表项"


def _mk(session):  # noqa: ANN001, ANN202
    from services.common.models import Blob, Chunk, Document, KnowledgeBase, User, Workspace

    tag = uuid.uuid4().hex[:8]
    user = User(email=f"kblist-{tag}@t.local", password_hash="x", display_name="列表统计")
    session.add(user)
    session.flush()
    ws = Workspace(name=f"kblist-ws-{tag}", owner_id=user.id)
    session.add(ws)
    session.flush()
    kb = KnowledgeBase(
        workspace_id=ws.id, name=f"kblist-{tag}", visibility="private",
        embed_model="BAAI/bge-small-zh-v1.5", chunk_size=500, chunk_overlap=50,
        created_by=user.id,
    )
    session.add(kb)
    session.flush()
    sha = f"kblistsha{tag}"
    session.add(Blob(sha256=sha, size_bytes=1, storage_path=f"{sha}/original"))
    session.flush()

    def doc(name, *, deleted=False, current=True, chunks=0):
        d = Document(
            kb_id=kb.id, file_name=name, content_hash=sha, blob_sha=sha,
            doc_source="upload", status="ready", is_current=current,
            deleted_at=dt.datetime.now(dt.UTC) if deleted else None,
            chunk_count=chunks,
        )
        session.add(d)
        session.flush()
        for i in range(chunks):
            session.add(Chunk(doc_id=d.id, chunk_index=i, content_norm=f"{name}-{i}"))
        session.flush()
        return d

    # 有效文档：2 份 / 3 个片段
    doc("a.txt", chunks=2)
    doc("b.txt", chunks=1)
    # 以下都不该计数：已删 / 非当前版本
    doc("deleted.txt", deleted=True, current=False, chunks=5)
    doc("old.txt", current=False, chunks=4)
    return {"kb_id": kb.id, "ws_id": ws.id, "user_id": user.id, "sha": sha}


def _drop(ids: dict) -> None:  # noqa: ANN001
    from sqlalchemy import select

    from services.common.db import sync_session_scope
    from services.common.models import (
        Blob,
        Chunk,
        Document,
        KnowledgeBase,
        User,
        Workspace,
    )

    with sync_session_scope() as s:
        s.execute(
            Chunk.__table__.delete().where(
                Chunk.doc_id.in_(select(Document.id).where(Document.kb_id == ids["kb_id"]))
            )
        )
        s.execute(Document.__table__.delete().where(Document.kb_id == ids["kb_id"]))
        s.execute(KnowledgeBase.__table__.delete().where(KnowledgeBase.id == ids["kb_id"]))
        s.execute(Workspace.__table__.delete().where(Workspace.id == ids["ws_id"]))
        s.execute(User.__table__.delete().where(User.id == ids["user_id"]))
        s.execute(Blob.__table__.delete().where(Blob.sha256 == ids["sha"]))


@pg
def test_aggregate_counts_only_current_and_live(run_async):
    from services.api.routers.kb import _kb_aggregate_counts
    from services.common.db import get_async_sessionmaker, sync_session_scope

    with sync_session_scope() as s:
        ids = _mk(s)
    kb_id = ids["kb_id"]

    async def go():
        factory = get_async_sessionmaker()
        async with factory() as session:
            return await _kb_aggregate_counts(session, [kb_id])

    try:
        docs, chunks = run_async(go())
        assert docs[kb_id] == 2, f"文档数应为 2（有效且 current），实际 {docs}"
        assert chunks[kb_id] == 3, f"片段数应为 3（有效且 current），实际 {chunks}"
    finally:
        _drop(ids)
