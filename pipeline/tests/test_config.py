import pytest

from tsukuba_pipeline.config import load_settings

REQUIRED = {
    "DATABASE_URL": "postgresql://example",
    "SUPABASE_URL": "https://example.supabase.co/",
    "SUPABASE_SERVICE_ROLE_KEY": "key",
}


@pytest.fixture
def env(monkeypatch):
    for name in ("SITE_URL", "AI_MODEL", "AI_MAX_DOCUMENTS", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    for name, value in REQUIRED.items():
        monkeypatch.setenv(name, value)
    return monkeypatch


def test_uses_defaults_when_optional_settings_are_unset(env):
    settings = load_settings()
    assert settings.site_url == "https://tsukuba-about.com"
    assert settings.ai_model == "claude-haiku-5-5"
    assert settings.ai_max_documents == 200


def test_treats_empty_optional_settings_as_unset_since_workflows_pass_missing_variables_as_empty_strings(env):
    for name in ("SITE_URL", "AI_MODEL", "AI_MAX_DOCUMENTS"):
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
    settings = load_settings()
    assert settings.site_url == "https://example.org"
    assert settings.ai_model == "claude-sonnet-5-5"
    assert settings.ai_max_documents == 40


def test_stops_with_a_message_when_a_required_setting_is_empty(env):
    env.setenv("DATABASE_URL", "")
    with pytest.raises(SystemExit, match="DATABASE_URL"):
        load_settings()
