import pytest

from tsukuba_pipeline.config import load_settings

REQUIRED = {
    "DATABASE_URL": "postgresql://example",
    "SUPABASE_URL": "https://example.supabase.co/",
    "SUPABASE_SERVICE_ROLE_KEY": "key",
}


@pytest.fixture
def env(monkeypatch):
    names = (
        "SITE_URL", "AI_MODEL", "AI_MAX_DOCUMENTS", "AI_MAX_COST_USD", "AI_MAX_DAILY_COST_USD", "ANTHROPIC_API_KEY"
    )
    for name in names:
        monkeypatch.delenv(name, raising=False)
    for name, value in REQUIRED.items():
        monkeypatch.setenv(name, value)
    return monkeypatch


def test_uses_defaults_when_optional_settings_are_unset(env):
    settings = load_settings()
    assert settings.site_url == "https://tsukuba-about.com"
    assert settings.ai_model == "claude-haiku-5-5"
    assert settings.ai_max_documents == 200
    assert settings.ai_max_cost_usd == 0.5
    assert settings.ai_max_daily_cost_usd == 1.7


def test_treats_empty_optional_settings_as_unset_since_workflows_pass_missing_variables_as_empty_strings(env):
    for name in ("SITE_URL", "AI_MODEL", "AI_MAX_DOCUMENTS", "AI_MAX_COST_USD", "AI_MAX_DAILY_COST_USD"):
        env.setenv(name, "")
    settings = load_settings()
    assert settings.site_url == "https://tsukuba-about.com"
    assert settings.ai_model == "claude-haiku-5-5"
    assert settings.ai_max_documents == 200
    assert settings.user_agent == "tsukuba-about-bot/0.1 (+https://tsukuba-about.com/about)"


def test_uses_given_optional_settings(env):
    env.setenv("SITE_URL", "https://example.org/")
    env.setenv("AI_MODEL", "claude-sonnet-5-5")
    env.setenv("AI_MAX_DOCUMENTS", "40")
    env.setenv("AI_MAX_COST_USD", "1.5")
    env.setenv("AI_MAX_DAILY_COST_USD", "3")
    settings = load_settings()
    assert settings.site_url == "https://example.org"
    assert settings.ai_model == "claude-sonnet-5-5"
    assert settings.ai_max_documents == 40
    assert settings.ai_max_cost_usd == 1.5
    assert settings.ai_max_daily_cost_usd == 3.0


def test_stops_with_a_message_when_a_required_setting_is_empty(env):
    env.setenv("DATABASE_URL", "")
    with pytest.raises(SystemExit, match="DATABASE_URL"):
        load_settings()
