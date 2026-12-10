import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str
    supabase_url: str
    service_role_key: str
    site_url: str
    anthropic_api_key: str | None
    ai_model: str
    ai_max_documents: int
    ai_max_cost_usd: float
    ai_max_daily_cost_usd: float

    @property
    def user_agent(self) -> str:
        return f"tsukuba-about-bot/0.1 (+{self.site_url}/about)"


def _require(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"環境変数 {name} を設定してください（.env.example を参照）")
    return value


def _optional(name: str, default: str) -> str:
    return os.environ.get(name) or default


def load_settings() -> Settings:
    return Settings(
        database_url=_require("DATABASE_URL"),
        supabase_url=_require("SUPABASE_URL").rstrip("/"),
        service_role_key=_require("SUPABASE_SERVICE_ROLE_KEY"),
        site_url=_optional("SITE_URL", "https://tsukuba-about.com").rstrip("/"),
        anthropic_api_key=os.environ.get("ANTHROPIC_API_KEY") or None,
        ai_model=_optional("AI_MODEL", "claude-haiku-5-5"),
        ai_max_documents=int(_optional("AI_MAX_DOCUMENTS", "200")),
        ai_max_cost_usd=float(_optional("AI_MAX_COST_USD", "0.5")),
        ai_max_daily_cost_usd=float(_optional("AI_MAX_DAILY_COST_USD", "1.7")),
    )
