"""生产/测试数据环境隔离（纯逻辑/纯 SQL 编译，不碰数据库）。

盯四件事：
1. `X-PKH-Env` 缺省 = production，非法值报错（fail-closed）；
2. 超管默认检索范围只用 `default_kb_ids`（自己的库 + 共享/公共）；
3. 显式 `kb_ids` 仍在 `readable_kb_ids` 内取交集（显式选他人私有库是允许的）；
4. 读写可见性 SQL 与 `can_write_kb` 都带当前环境条件。
"""

from __future__ import annotations

from sqlalchemy.dialects import postgresql

from services.common.auth import (
    UserContext,
    build_kb_scope_sql,
    build_qdrant_filter,
    can_write_kb,
    visible_kb_clause,
    writable_kb_clause,
)
from services.common.data_env import parse_data_env
from services.common.models import KnowledgeBase


def _ctx(**kw) -> UserContext:
    base = dict(
        user_id=1,
        display_name="u",
        email="u@example.com",
        api_key_id=None,
        workspace_ids=frozenset({1}),
        readable_kb_ids=frozenset({1, 2, 3}),
    )
    base.update(kw)
    return UserContext(**base)


def test_parse_env_defaults_to_production():
    assert parse_data_env(None) == "production"
    assert parse_data_env("") == "production"
    assert parse_data_env("  ") == "production"
    assert parse_data_env("production") == "production"
    assert parse_data_env("TEST") == "test"


def test_parse_env_rejects_unknown():
    import pytest

    with pytest.raises(ValueError):
        parse_data_env("staging")


def test_superadmin_default_scope_excludes_others_private():
    c = _ctx(is_superadmin=True, default_kb_ids=frozenset({1, 3}))
    flt = build_qdrant_filter(c)
    assert flt["must"][0]["key"] == "kb_id"
    assert flt["must"][0]["match"]["any"] == [1, 3]


def test_explicit_kb_ids_still_allow_superadmin_selecting_others_private():
    c = _ctx(is_superadmin=True, default_kb_ids=frozenset({1, 3}))
    flt = build_qdrant_filter(c, kb_ids={2})
    assert flt["must"][0]["match"]["any"] == [2]


def test_default_scope_falls_back_to_readable_for_plain_context():
    c = _ctx()  # default_kb_ids=None
    assert c.default_scope_ids() == c.readable_kb_ids


def test_postgres_scope_sql_uses_default_scope():
    c = _ctx(is_superadmin=True, default_kb_ids=frozenset({1}))
    expr = build_kb_scope_sql(c).compile(
        dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}
    )
    text = str(expr)
    assert "knowledge_bases.id IN (1)" in text.replace("'\n", "") or "IN (1)" in text
    assert "2, 3" not in text


def test_visible_and_writable_sql_carry_env_filter():
    for fn in (visible_kb_clause, writable_kb_clause):
        for superadmin in (False, True):
            c = _ctx(is_superadmin=superadmin, data_env="test")
            sql = str(
                fn(c, model=KnowledgeBase).compile(
                    dialect=postgresql.dialect(),
                    compile_kwargs={"literal_binds": True},
                )
            )
            assert "knowledge_bases.env = 'test'" in sql, (
                f"{fn.__name__} superadmin={superadmin} 缺环境过滤：{sql}"
            )


def test_can_write_kb_rejects_cross_env_even_for_superadmin():
    class _Kb:
        visibility = "private"
        created_by = 1
        workspace_id = 1
        env = "test"

    prod_su = _ctx(is_superadmin=True, data_env="production")
    test_su = _ctx(is_superadmin=True, data_env="test")
    assert can_write_kb(prod_su, _Kb()) is False
    assert can_write_kb(test_su, _Kb()) is True
