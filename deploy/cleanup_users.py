"""精简测试账号并合并源账号数据到目标账号。

默认 dry-run；`--apply` 才执行。

规则：
- 保留系统/目标账号：KEEP_IDS 中的账号（巡检、照片库、目标用户）。
- 源账号数据（KB/文档/工作区/成员/审计）合并到目标账号；测试夹具会话与旧 Key 不迁移。
- 旧超管的真实会话按白名单保留给目标账号，空工作区删除。
- 其余测试账号全部删除；其名下的知识库（均为 test 环境）一并删除。
- 最后重建 BM25 / 清理 Qdrant 孤儿点（等价于 `eval/_reset.reset_users_and_bm25` 的第 3 步）。
"""

from __future__ import annotations

import os

# 离线加载模型（handle_reindex 会加载 bge-small；否则会尝试联网连接 HF 并卡住）
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import argparse

from sqlalchemy import delete, select, update

from services.common.db import get_sync_sessionmaker
from services.common.models import (
    ApiKey,
    AuditLog,
    ChatSession,
    KnowledgeBase,
    LlmSettings,
    User,
    Workspace,
    WorkspaceInvite,
    WorkspaceMember,
)

KEEP_IDS = {6871, 3125, 3964}
TARGET_ID = 6871
SOURCE_ID = 1
OLD_ADMIN_ID = 5164


def _merge(s, src: int, dst: int, *, keep_session_ids: set[int] | None = None) -> dict:
    counts = {}
    counts["kbs"] = s.execute(
        update(KnowledgeBase).where(KnowledgeBase.created_by == src).values(created_by=dst)
    ).rowcount
    counts["docs"] = s.execute(
        update(__import__("services.common.models", fromlist=["Document"]).Document)
        .where(__import__("services.common.models", fromlist=["Document"]).Document.uploaded_by == src)
        .values(uploaded_by=dst)
    ).rowcount
    if keep_session_ids:
        counts["sessions_moved"] = s.execute(
            update(ChatSession)
            .where(ChatSession.user_id == src, ChatSession.id.in_(keep_session_ids))
            .values(user_id=dst)
        ).rowcount
    counts["sessions_deleted"] = s.execute(
        delete(ChatSession).where(ChatSession.user_id == src)
    ).rowcount
    # 工作区归属
    counts["workspaces"] = s.execute(
        update(Workspace).where(Workspace.owner_id == src).values(owner_id=dst)
    ).rowcount
    # 工作区成员：dst 已在则删 src 的行；否则把 src 改成 dst
    for wm in s.scalars(select(WorkspaceMember).where(WorkspaceMember.user_id == src)).all():
        existing = s.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == wm.workspace_id,
                WorkspaceMember.user_id == dst,
            )
        ).scalar_one_or_none()
        if existing is not None:
            if wm.role == "owner":
                existing.role = "owner"
            s.delete(wm)
        else:
            wm.user_id = dst
    counts["invited_by"] = s.execute(
        update(WorkspaceMember)
        .where(WorkspaceMember.invited_by == src)
        .values(invited_by=dst)
    ).rowcount
    counts["invites_created"] = s.execute(
        update(WorkspaceInvite)
        .where(WorkspaceInvite.created_by == src)
        .values(created_by=dst)
    ).rowcount
    counts["invites_redeemed"] = s.execute(
        update(WorkspaceInvite)
        .where(WorkspaceInvite.redeemed_by == src)
        .values(redeemed_by=dst)
    ).rowcount
    counts["audit"] = s.execute(
        update(AuditLog).where(AuditLog.user_id == src).values(user_id=dst)
    ).rowcount
    counts["llm_settings"] = s.execute(
        update(LlmSettings).where(LlmSettings.updated_by == src).values(updated_by=dst)
    ).rowcount
    counts["api_keys_deleted"] = s.execute(
        delete(ApiKey).where(ApiKey.user_id == src)
    ).rowcount
    s.flush()
    return counts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    Session = get_sync_sessionmaker()
    with Session() as s:
        users = {u.id: u for u in s.scalars(select(User).order_by(User.id)).all()}
        print(f"执行前用户数：{len(users)}")
        print("保留：", [(i, users[i].email, users[i].display_name) for i in sorted(KEEP_IDS)])
        to_delete = sorted(set(users) - KEEP_IDS)
        print(f"待删除账号 {len(to_delete)} 个：")
        for uid in to_delete:
            u = users[uid]
            print(f"  #{uid} {u.email} ({u.display_name}/{u.role})")

        # 将被删除测试账号名下的 KB（移除后不留无主测试库；
        # 源账号的 KB 会合并给目标账号，不能删）
        orphan_kbs = s.scalars(
            select(KnowledgeBase).where(
                KnowledgeBase.created_by.in_(to_delete),
                KnowledgeBase.created_by.notin_([SOURCE_ID, OLD_ADMIN_ID]),
            )
        ).all()
        kb_to_delete_ids = [k.id for k in orphan_kbs]
        print(f"随测试账号删除的知识库：{len(orphan_kbs)} 个")
        print(
            "其文档/chunk：",
            s.execute(
                __import__("sqlalchemy").text(
                    "SELECT count(DISTINCT d.id), count(c.id) FROM documents d "
                    "LEFT JOIN chunks c ON c.doc_id=d.id "
                    "WHERE d.kb_id = ANY(:kb_ids)"
                ),
                {"kb_ids": [k.id for k in orphan_kbs]},
            ).first(),
        )

        if not args.apply:
            print("\n[dry-run] 未写入；确认后加 --apply")
            return

        # 1) 源账号 → 目标账号（测试夹具会话不迁）
        c1 = _merge(s, SOURCE_ID, TARGET_ID, keep_session_ids=set())
        print("合并 1→6871：", c1)
        # 2) 旧超管 → 保留白名单真实会话
        c2 = _merge(s, OLD_ADMIN_ID, TARGET_ID, keep_session_ids={1642})
        print("合并 5164→6871：", c2)
        # 3) 删除测试 KB（上面 merge 已把 1 的 KB 转给 6871；其余都在 delete 列表里）
        if kb_to_delete_ids:
            s.execute(delete(KnowledgeBase).where(KnowledgeBase.id.in_(kb_to_delete_ids)))
        # 4) 删除其余测试用户（先把不等于 1/5164 的待删集合重算，1/5164 已清空数据）
        remaining_delete = sorted(set(to_delete) - {SOURCE_ID, OLD_ADMIN_ID})
        if remaining_delete:
            s.execute(delete(User).where(User.id.in_(remaining_delete)))
        s.execute(delete(User).where(User.id.in_([SOURCE_ID, OLD_ADMIN_ID])))
        s.commit()

    # 6) 重建 BM25 + 清 Qdrant 孤儿点（标准清理第三步）
    from services.worker.handlers import handle_reindex

    with Session() as s:
        handle_reindex(s, doc_id=None, payload={}, progress=lambda _x: None)
        s.commit()

    with Session() as s:
        left = s.scalars(select(User).order_by(User.id)).all()
        print("\n执行后用户：", [(u.id, u.email, u.display_name, u.role) for u in left])
        print("剩余 KB：", s.execute(__import__("sqlalchemy").text("select count(*) from knowledge_bases")).scalar())
        print("剩余会话：", s.execute(__import__("sqlalchemy").text("select count(*) from chat_sessions")).scalar())
        print("剩余工作区：", s.execute(__import__("sqlalchemy").text("select count(*) from workspaces")).scalar())


if __name__ == "__main__":
    main()
