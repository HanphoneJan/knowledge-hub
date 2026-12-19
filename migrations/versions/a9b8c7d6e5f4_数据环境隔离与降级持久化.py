"""生产/测试环境隔离字段 + 会话降级持久化

Revision ID: a9b8c7d6e5f4
Revises: b7d2e9f4a1c3
Create Date: 2026-12-19

- `knowledge_bases.env` / `chat_sessions.env`：`production`（默认）/ `test`
- `chat_messages.generator` / `degraded`：记录这一轮实际用的生成器与降级原因
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a9b8c7d6e5f4"
down_revision: str | None = "b7d2e9f4a1c3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "knowledge_bases",
        sa.Column(
            "env", sa.Text(), nullable=False, server_default=sa.text("'production'")
        ),
    )
    op.create_check_constraint(
        "ck_kb_env", "knowledge_bases", "env IN ('production', 'test')"
    )
    op.create_index("ix_kb_env", "knowledge_bases", ["env"])

    op.add_column(
        "chat_sessions",
        sa.Column(
            "env", sa.Text(), nullable=False, server_default=sa.text("'production'")
        ),
    )
    op.create_check_constraint(
        "ck_session_env", "chat_sessions", "env IN ('production', 'test')"
    )
    op.create_index("ix_session_env", "chat_sessions", ["env"])

    op.add_column("chat_messages", sa.Column("generator", sa.Text(), nullable=True))
    op.add_column("chat_messages", sa.Column("degraded", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("chat_messages", "degraded")
    op.drop_column("chat_messages", "generator")
    op.drop_index("ix_session_env", table_name="chat_sessions")
    op.drop_constraint("ck_session_env", "chat_sessions", type_="check")
    op.drop_column("chat_sessions", "env")
    op.drop_index("ix_kb_env", table_name="knowledge_bases")
    op.drop_constraint("ck_kb_env", "knowledge_bases", type_="check")
    op.drop_column("knowledge_bases", "env")
