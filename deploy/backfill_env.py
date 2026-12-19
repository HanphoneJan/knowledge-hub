"""存量数据环境归类：把历史测试账号名下的 KB / 会话标成 `test`。

默认 dry-run（只打印），加 `--apply` 才落库；不删除任何数据，可逆。

保留为 production 的真实账号（不要按域名一刀切）：
- 1  hanphone@local.test（项目主账号，含 KB 1/2/3）
- 2  teammate@local.test
- 3125 monitor@local.test（巡检账号）
- 5164 admin@t.local（超管账号）
- 6871 OIDC 真实账号（邮箱不是测试域名，本就不匹配）

用法：
    uv run python deploy/backfill_env.py            # dry-run
    uv run python deploy/backfill_env.py --apply    # 执行
"""

from __future__ import annotations

import argparse

from sqlalchemy import select, update

from services.common.db import get_sync_sessionmaker
from services.common.models import ChatSession, KnowledgeBase, User

REAL_USER_IDS = frozenset({1, 2, 3125, 5164, 6871})
TEST_EXACT_EMAILS = frozenset({"demo@local", "photos@keeper.pkh"})


def is_test_account(user_id: int | None, email: str | None) -> bool:
    if user_id is None or email is None:
        return False
    if user_id in REAL_USER_IDS:
        return False
    e = email.strip().lower()
    if e in TEST_EXACT_EMAILS:
        return True
    return e.endswith("@t.local") or e.endswith("@local.test")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="真正写入数据库（默认只打印）")
    args = ap.parse_args()

    Session = get_sync_sessionmaker()
    with Session() as s:
        users = {u.id: u for u in s.scalars(select(User)).all()}
        kbs = s.scalars(select(KnowledgeBase).order_by(KnowledgeBase.id)).all()
        sessions = s.scalars(select(ChatSession).order_by(ChatSession.id)).all()

        kb_to_test = [
            kb
            for kb in kbs
            if kb.env != "test"
            and is_test_account(
                kb.created_by, users.get(kb.created_by).email if kb.created_by in users else None
            )
        ]
        sess_to_test = [
            row
            for row in sessions
            if row.env != "test"
            and is_test_account(
                row.user_id, users.get(row.user_id).email if row.user_id in users else None
            )
        ]

        print(f"候选测试 KB：{len(kb_to_test)} / {len(kbs)}")
        for kb in kb_to_test:
            owner = users.get(kb.created_by)
            email = owner.email if owner else "-"
            print(f"  KB #{kb.id} {kb.name!r} owner={kb.created_by} {email}")
        print(f"\n候选测试会话：{len(sess_to_test)} / {len(sessions)}")
        for row in sess_to_test[:20]:
            print(f"  session #{row.id} user={row.user_id} title={row.title!r}")
        if len(sess_to_test) > 20:
            print(f"  ... 另有 {len(sess_to_test) - 20} 条")

        # 已标 test 的统计（幂等核对）
        n_kb_test = sum(1 for kb in kbs if kb.env == "test")
        n_sess_test = sum(1 for row in sessions if row.env == "test")
        print(f"\n当前已是 test：KB {n_kb_test}，会话 {n_sess_test}")

        if not args.apply:
            print("\n[dry-run] 未写入；确认后加 --apply")
            return

        for kb in kb_to_test:
            kb.env = "test"
        for row in sess_to_test:
            row.env = "test"
        # 兜底：确保显式 production 都不是候选对象
        s.execute(
            update(KnowledgeBase)
            .where(KnowledgeBase.id.in_([kb.id for kb in kb_to_test]))
            .values(env="test")
        )
        s.execute(
            update(ChatSession)
            .where(ChatSession.id.in_([row.id for row in sess_to_test]))
            .values(env="test")
        )
        s.commit()
        print(
            f"\n已更新：KB {len(kb_to_test)} 个、会话 {len(sess_to_test)} 条 → test"
        )


if __name__ == "__main__":
    main()
