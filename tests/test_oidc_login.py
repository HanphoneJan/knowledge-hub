"""hanphone-blog OIDC 登录：PKCE / state / 一次性登录码 / id_token 校验 / 自动建号。"""
from __future__ import annotations

import base64
import json
import time
import uuid
from types import SimpleNamespace

import pytest

from services.api import oidc


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _fake_settings():
    return SimpleNamespace(
        oidc_issuer="https://hanphone.cn/api/oidc",
        oidc_client_id="knowledge-hub",
        oidc_client_secret="test-secret",
        oidc_redirect_uri="https://memory.hanphone.cn/api/v1/auth/oidc/callback",
        oidc_public_url="https://memory.hanphone.cn",
    )


def test_pkce_matches_rfc7636_vector():
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    assert oidc.pkce_challenge(verifier) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"


def test_authorize_url_and_one_time_state(monkeypatch):
    monkeypatch.setattr(oidc, "get_settings", _fake_settings)
    state, nonce, verifier = oidc.begin_login()
    doc = {"authorization_endpoint": "https://hanphone.cn/api/oidc/authorize"}
    url = oidc.authorize_url(doc, state, nonce, verifier)
    assert url.startswith("https://hanphone.cn/api/oidc/authorize?")
    for needle in (
        "response_type=code",
        "client_id=knowledge-hub",
        "code_challenge_method=S256",
        f"state={state}",
        f"nonce={nonce}",
        "redirect_uri=https%3A%2F%2Fmemory.hanphone.cn%2Fapi%2Fv1%2Fauth%2Foidc%2Fcallback",
    ):
        assert needle in url
    pending = oidc.take_pending(state)
    assert pending is not None and pending.verifier == verifier
    assert oidc.take_pending(state) is None, "state 必须一次性"


def test_login_code_is_one_time():
    code = oidc.put_login_code({"api_key": "x"})
    assert oidc.take_login_code(code) == {"api_key": "x"}
    assert oidc.take_login_code(code) is None
    assert oidc.take_login_code("not-exist") is None


def _id_token(claims: dict) -> str:
    header = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
    payload = _b64(json.dumps(claims).encode())
    return f"{header}.{payload}.sig"


def test_id_token_claims_validation(monkeypatch):
    monkeypatch.setattr(oidc, "get_settings", _fake_settings)
    now = int(time.time())
    good = {
        "iss": "https://hanphone.cn/api/oidc",
        "aud": "knowledge-hub",
        "nonce": "n1",
        "exp": now + 60,
    }
    oidc._check_id_token_claims(_id_token(good), nonce="n1")
    for bad, nonce in (
        ({**good, "nonce": "other"}, "n1"),
        ({**good, "aud": "another-client"}, "n1"),
        ({**good, "iss": "https://evil.example"}, "n1"),
        ({**good, "exp": now - 1}, "n1"),
    ):
        with pytest.raises(oidc.OidcError):
            oidc._check_id_token_claims(_id_token(bad), nonce=nonce)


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


@pg
def test_callback_provisions_user_and_exchange_returns_key(monkeypatch, run_async):
    from sqlalchemy import delete, select
    from starlette.requests import Request

    from services.api.routers import auth as auth_router
    from services.common.db import get_async_sessionmaker, sync_session_scope
    from services.common.models import ApiKey, User, Workspace, WorkspaceMember
    from services.common.schemas import OidcExchangeReq

    email = f"oidc-{uuid.uuid4().hex[:10]}@t.local"
    state, _nonce, _verifier = oidc.begin_login()

    async def fake_complete(code, pending):  # noqa: ANN001, ANN202
        assert code == "test-code"
        return {
            "sub": "7",
            "preferred_username": "admin",
            "name": "OIDC 测试",
            "email": email,
            "groups": ["ops-admins"],
        }

    monkeypatch.setattr(auth_router.oidc, "enabled", lambda: True)
    monkeypatch.setattr(auth_router.oidc, "complete_login", fake_complete)
    monkeypatch.setattr(auth_router, "_public_base", lambda: "https://memory.hanphone.cn")

    def make_request(state_value: str):
        qs = f"code=test-code&state={state_value}".encode()
        headers = [(b"cookie", f"pkh_oidc_state={state_value}".encode())]
        return Request(
            {
                "type": "http",
                "method": "GET",
                "path": "/api/v1/auth/oidc/callback",
                "query_string": qs,
                "headers": headers,
                "scheme": "https",
                "server": ("memory.hanphone.cn", 443),
                "client": ("127.0.0.1", 1234),
                "root_path": "",
            }
        )

    async def go():
        factory = get_async_sessionmaker()
        async with factory() as session:
            resp = await auth_router.oidc_callback(make_request(state), session)
            loc = resp.headers["location"]
            assert loc.startswith("https://memory.hanphone.cn/login?oidc_code=")
            login_code = loc.split("oidc_code=", 1)[1]

            # 同一个 state 不能再用
            resp2 = await auth_router.oidc_callback(make_request(state), session)
            assert "oidc_error=" in resp2.headers["location"]

            body = await auth_router.oidc_exchange(OidcExchangeReq(code=login_code))
            assert body.api_key.startswith("sk-")
            assert body.user.email == email
            assert body.user.role == "superadmin"
            with pytest.raises(Exception):
                await auth_router.oidc_exchange(OidcExchangeReq(code=login_code))
            return body.api_key

    try:
        key = run_async(go())
        assert key
    finally:
        with sync_session_scope() as s:
            u = s.execute(select(User).where(User.email == email)).scalar_one_or_none()
            if u is not None:
                s.execute(delete(ApiKey).where(ApiKey.user_id == u.id))
                ws_ids = list(s.execute(select(Workspace.id).where(Workspace.owner_id == u.id)).scalars())
                if ws_ids:
                    s.execute(delete(WorkspaceMember).where(WorkspaceMember.workspace_id.in_(ws_ids)))
                    s.execute(delete(Workspace).where(Workspace.id.in_(ws_ids)))
                s.execute(delete(User).where(User.id == u.id))
