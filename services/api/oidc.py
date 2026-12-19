"""hanphone-blog OIDC 登录（授权码 + PKCE S256）。

为什么用 OIDC 而不是把博客密码转发过来：
- 知识库后端**不接触** hanphone 账号密码；
- hanphone-blog 已有内置 OIDC Provider（`https://hanphone.cn/api/oidc`），
  通过 `OIDC_CLIENTS` 给 knowledge-hub 开第二个第一方客户端即可；
- 授权码换 token 与取 userinfo 是后端到后端的 HTTPS 调用；浏览器只看到一次性的
  `oidc_code`（2 分钟、单次消费），最终换回知识库自己的 API Key。

安全要点：
- `state` 服务端一次性保存 + 浏览器 HttpOnly cookie 绑定，防登录 CSRF；
- PKCE S256 防授权码被中途截获后直接兑换；
- `id_token` 的 `nonce` / `aud` / `iss` / `exp` 会核对（与 token 端点同一 TLS 连接），
  身份字段以 `/userinfo` 的响应为准（access_token 单次消费）。
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import secrets
import time
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from ..common.config import get_settings

logger = logging.getLogger(__name__)

DISCOVERY_TTL_S = 300.0
STATE_TTL_S = 600.0
LOGIN_CODE_TTL_S = 120.0

_discovery_cache: tuple[float, dict] | None = None


class OidcError(Exception):
    """OIDC 流程中的可预期失败（回调只回错误码，不把内部细节给前端）。"""


@dataclass
class PendingLogin:
    nonce: str
    verifier: str
    expires_at: float


@dataclass
class LoginCodeEntry:
    payload: dict
    expires_at: float


_pending: dict[str, PendingLogin] = {}
_login_codes: dict[str, LoginCodeEntry] = {}


def enabled() -> bool:
    s = get_settings()
    return bool(
        s.oidc_issuer.strip()
        and s.oidc_client_id.strip()
        and s.oidc_client_secret.strip()
        and s.oidc_redirect_uri.strip()
    )


def provider_login_url() -> str:
    return "/api/v1/auth/oidc/login"


def _issuer() -> str:
    return get_settings().oidc_issuer.strip().rstrip("/")


def _cleanup(now: float) -> None:
    for k, v in list(_pending.items()):
        if v.expires_at <= now:
            _pending.pop(k, None)
    for k, v in list(_login_codes.items()):
        if v.expires_at <= now:
            _login_codes.pop(k, None)


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def begin_login() -> tuple[str, str, str]:
    """生成 state / nonce / PKCE verifier 并登记（返回 state, nonce, verifier）。"""
    now = time.time()
    _cleanup(now)
    state = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(48)
    _pending[state] = PendingLogin(nonce=nonce, verifier=verifier, expires_at=now + STATE_TTL_S)
    return state, nonce, verifier


def pkce_challenge(verifier: str) -> str:
    return _b64url(hashlib.sha256(verifier.encode("ascii")).digest())


def take_pending(state: str) -> PendingLogin | None:
    _cleanup(time.time())
    entry = _pending.pop(state, None)
    if entry is None or entry.expires_at <= time.time():
        return None
    return entry


def put_login_code(payload: dict) -> str:
    now = time.time()
    _cleanup(now)
    code = secrets.token_urlsafe(32)
    _login_codes[code] = LoginCodeEntry(payload=payload, expires_at=now + LOGIN_CODE_TTL_S)
    return code


def take_login_code(code: str) -> dict | None:
    _cleanup(time.time())
    entry = _login_codes.pop(code, None)
    if entry is None or entry.expires_at <= time.time():
        return None
    return entry.payload


async def discover() -> dict:
    global _discovery_cache
    issuer = _issuer()
    if not issuer:
        raise OidcError("未配置 OIDC issuer")
    now = time.monotonic()
    if _discovery_cache and _discovery_cache[0] > now and _discovery_cache[1].get("issuer") == issuer:
        return _discovery_cache[1]
    url = issuer + "/.well-known/openid-configuration"
    try:
        async with httpx.AsyncClient(timeout=10.0, trust_env=False) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            doc = resp.json()
    except Exception as exc:  # noqa: BLE001
        raise OidcError(f"OIDC 发现失败: {exc}") from exc
    if str(doc.get("issuer", "")).rstrip("/") != issuer:
        raise OidcError("OIDC issuer 不匹配")
    for key in ("authorization_endpoint", "token_endpoint", "userinfo_endpoint"):
        if not str(doc.get(key) or "").strip():
            raise OidcError(f"OIDC 发现缺少 {key}")
    _discovery_cache = (now + DISCOVERY_TTL_S, doc)
    return doc


def authorize_url(doc: dict, state: str, nonce: str, verifier: str) -> str:
    s = get_settings()
    params = {
        "response_type": "code",
        "client_id": s.oidc_client_id.strip(),
        "redirect_uri": s.oidc_redirect_uri.strip(),
        "scope": "openid profile email",
        "state": state,
        "nonce": nonce,
        "code_challenge": pkce_challenge(verifier),
        "code_challenge_method": "S256",
    }
    endpoint = str(doc["authorization_endpoint"])
    sep = "&" if "?" in endpoint else "?"
    return endpoint + sep + urlencode(params)


def _check_id_token_claims(id_token: str, *, nonce: str) -> None:
    """核对 id_token 的 issuer/audience/nonce/exp。

    ⚠️ 这里不做 RSA 签名验签：token 是从我们主动发起、带客户端密钥并校验证书的
    HTTPS token_endpoint 直接拿到的；身份字段随后又用 access_token 走 `/userinfo`
    取了一次。签名验签需要引入 JWT/加密库，收益只是在 TLS 已保证的通道上再校一次。
    """
    try:
        _, payload_b64, _ = id_token.split(".")
        padding = "=" * (-len(payload_b64) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload_b64 + padding))
    except Exception as exc:  # noqa: BLE001
        raise OidcError("id_token 无法解析") from exc
    s = get_settings()
    if str(claims.get("iss", "")).rstrip("/") != _issuer():
        raise OidcError("id_token issuer 不匹配")
    aud = claims.get("aud")
    aud_list = aud if isinstance(aud, list) else [aud]
    if s.oidc_client_id.strip() not in aud_list:
        raise OidcError("id_token audience 不匹配")
    if claims.get("nonce") != nonce:
        raise OidcError("id_token nonce 不匹配")
    exp = claims.get("exp")
    if not isinstance(exp, (int, float)) or exp <= time.time():
        raise OidcError("id_token 已过期")


async def complete_login(code: str, pending: PendingLogin) -> dict:
    """用授权码换 token，再取 userinfo，返回身份 claims。"""
    doc = await discover()
    s = get_settings()
    try:
        async with httpx.AsyncClient(timeout=15.0, trust_env=False) as client:
            token_resp = await client.post(
                str(doc["token_endpoint"]),
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": s.oidc_redirect_uri.strip(),
                    "code_verifier": pending.verifier,
                    "client_id": s.oidc_client_id.strip(),
                    "client_secret": s.oidc_client_secret.strip(),
                },
            )
            if token_resp.status_code != 200:
                logger.warning("OIDC token 兑换失败：HTTP %s", token_resp.status_code)
                raise OidcError("token 兑换失败")
            token = token_resp.json()
            if token.get("id_token"):
                _check_id_token_claims(str(token["id_token"]), nonce=pending.nonce)
            access_token = token.get("access_token")
            if not access_token:
                raise OidcError("token 响应缺少 access_token")
            info_resp = await client.get(
                str(doc["userinfo_endpoint"]),
                headers={"Authorization": f"Bearer {access_token}"},
            )
            if info_resp.status_code != 200:
                logger.warning("OIDC userinfo 失败：HTTP %s", info_resp.status_code)
                raise OidcError("userinfo 获取失败")
            claims = info_resp.json()
    except OidcError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise OidcError(f"OIDC 请求失败: {exc}") from exc
    if not isinstance(claims, dict) or not claims.get("sub"):
        raise OidcError("userinfo 缺少 sub")
    return claims
