import json

import pytest
from pydantic import ValidationError

from tests.test_extract_ai import event_page
from tsukuba_pipeline.offline_ai import ExportPageModel, ReplayPageModel, page_key, prepare_offline_directory


def test_export_writes_the_page_text_and_yields_no_record(tmp_path):
    model = ExportPageModel(tmp_path)
    page = model.extract("本文", "https://a.example/e/1.html")
    assert page.is_event is False
    saved = json.loads((tmp_path / "pending" / f"{page_key('https://a.example/e/1.html')}.json").read_text())
    assert saved == {"url": "https://a.example/e/1.html", "text": "本文"}


def test_replay_reads_a_response_written_for_that_url(tmp_path):
    (tmp_path / "responses").mkdir()
    url = "https://a.example/e/1.html"
    (tmp_path / "responses" / f"{page_key(url)}.json").write_text(event_page().model_dump_json())
    assert ReplayPageModel(tmp_path, model="m").extract("本文", url).name.value == "冬のおはなし会"


def test_replay_skips_pages_without_a_response(tmp_path):
    model = ReplayPageModel(tmp_path, model="m")
    assert model.extract("本文", "https://a.example/none.html").is_event is False
    assert model.missing == 1


def test_replay_rejects_a_response_that_breaks_the_schema(tmp_path):
    (tmp_path / "responses").mkdir()
    url = "https://a.example/e/2.html"
    (tmp_path / "responses" / f"{page_key(url)}.json").write_text('{"is_event": true, "name": "冬祭り"}')
    with pytest.raises(ValidationError):
        ReplayPageModel(tmp_path, model="m").extract("本文", url)


def test_preparing_the_directory_writes_the_schema_and_the_same_rules_as_the_api_prompt(tmp_path):
    prepare_offline_directory(tmp_path)
    schema = json.loads((tmp_path / "schema.json").read_text())
    assert "occurrences" in schema["properties"]
    guide = (tmp_path / "instructions.md").read_text()
    assert "書かれていない値は null にする" in guide
    assert (tmp_path / "pending").is_dir() and (tmp_path / "responses").is_dir()
