"""数据环境（生产 / 测试）常量与请求头解析。

- 默认 `production`：缺省请求头就是生产环境；非法值直接报错（fail-closed）。
- 过滤入口统一在 `services/common/auth.py`，这里只做字面量与解析。
"""

from __future__ import annotations

DATA_ENV_HEADER = "X-PKH-Env"
ENV_PRODUCTION = "production"
ENV_TEST = "test"
DATA_ENVS = (ENV_PRODUCTION, ENV_TEST)
DEFAULT_DATA_ENV = ENV_PRODUCTION


def parse_data_env(raw: str | None) -> str:
    """把请求头归一成合法环境；缺省 = production，非法值抛 ValueError。"""
    if raw is None or not str(raw).strip():
        return DEFAULT_DATA_ENV
    val = str(raw).strip().lower()
    if val not in DATA_ENVS:
        raise ValueError(f"未知的数据环境 {raw!r}，可用：production / test")
    return val
