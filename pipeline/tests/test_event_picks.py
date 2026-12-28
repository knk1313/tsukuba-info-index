import json
from datetime import UTC, date, datetime
from urllib.parse import urlsplit

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_picks import EVENT_PICKS, parse_picks
from tsukuba_pipeline.event_categories import RULES
from tsukuba_pipeline.municipalities import CITIES
from tsukuba_pipeline.registry import RULE_ADAPTERS
from tsukuba_pipeline.summarize import MAX_SENTENCE_CHARS

FIRST_DAY = date(2026, 12, 28)
SOURCES_WE_MAY_NOT_USE = (
    "ttca.jp",
    "ibarakiguide.jp",
    "connpass.com",
    "doorkeeper.jp",
    "peatix.com",
    "tsukuba.ac.jp",
    "city.tsukubamirai.lg.jp",
    "expocenter.or.jp",
    "toridebunka.com",
    "toride-kankou.net",
    "pref.ibaraki.jp",
)
CATEGORIES = {slug for slug, _ in RULES} | {"other"}


def entry(**overrides) -> dict:
    data = {
        "key": "example-2027",
        "checked_at": "2026-12-28T09:00:00+09:00",
        "name": "テスト出初式",
        "city_slug": "tsukuba",
        "category_slug": "community",
        "summary": "市の消防団による新年の式です。",
        "occurrences": [{"starts_on": "2027-01-09", "start_time": "09:00"}],
        "official_url": "https://example.com/dezome.html",
        "evidence": {"name": "テスト出初式", "occurrences": "1月9日(土)午前9時", "year": "令和9年"},
    }
    return data | overrides


def body(*entries: dict) -> bytes:
    return json.dumps(list(entries), ensure_ascii=False).encode()


def published(today: date = FIRST_DAY):
    return [
        record
        for document in EVENT_PICKS.fetch(None)
        for record in EVENT_PICKS.extract(document, ExtractContext(today))
    ]


def test_is_registered_as_a_hand_checked_source_that_needs_no_ai():
    assert RULE_ADAPTERS["event-picks"] is EVENT_PICKS
    spec = EVENT_PICKS.spec
    assert (spec.fetch_method, spec.open_data, spec.commercial_use) == ("manual", False, "allowed")


def test_reads_one_document_per_season_so_that_adding_a_season_does_not_read_the_others_again():
    documents = EVENT_PICKS.fetch(None)
    assert len(documents) == len({document.url for document in documents}) >= 1


def test_keys_are_unique_across_the_seasons():
    keys = [entry["key"] for document in EVENT_PICKS.fetch(None) for entry in json.loads(document.body)]
    assert len(keys) == len(set(keys))


def test_links_the_official_page_and_carries_the_time_it_was_looked_at():
    [record] = parse_picks(body(entry()))
    assert record.source_url == record.official_url == "https://example.com/dezome.html"
    assert record.verified_at == datetime(2026, 12, 28, 0, 0, tzinfo=UTC)


def test_a_session_without_a_last_day_lasts_one_day():
    [record] = parse_picks(body(entry()))
    assert record.occurrences[0].ends_on == date(2027, 1, 9)


@pytest.mark.parametrize(
    "missing",
    ["checked_at", "official_url", "evidence", "city_slug", "category_slug", "summary", "occurrences"],
)
def test_refuses_an_entry_without_what_is_needed_to_trace_or_publish_it(missing):
    data = entry()
    del data[missing]
    with pytest.raises((KeyError, ValueError)):
        parse_picks(body(data))


@pytest.mark.parametrize("quote", ["name", "occurrences", "year"])
def test_refuses_an_entry_without_the_words_that_prove_the_name_the_day_and_the_year(quote):
    data = entry()
    del data["evidence"][quote]
    with pytest.raises(ValueError):
        parse_picks(body(data))


def test_refuses_a_misspelled_field_instead_of_dropping_the_fact_silently():
    with pytest.raises(ValueError):
        parse_picks(body(entry(venue="市役所")))


def test_refuses_two_entries_with_the_same_key():
    with pytest.raises(ValueError):
        parse_picks(body(entry(), entry()))


def test_refuses_a_time_of_checking_that_has_not_come_yet():
    with pytest.raises(ValueError):
        parse_picks(body(entry()), now=datetime(2026, 12, 27, tzinfo=UTC))


def test_an_event_can_be_marked_as_cancelled_by_hand():
    [record] = parse_picks(body(entry(event_status="cancelled")))
    assert record.event_status == "cancelled"
    assert parse_picks(body(entry()))[0].event_status == "scheduled"


def test_an_event_whose_last_day_has_passed_is_not_brought_in():
    keys = {record.external_key for record in published(date(2027, 1, 10))}
    assert "ushiku-dezomeshiki-2027" not in keys
    assert "ushiku-daibutsu-shushoe-2027" not in keys
    assert "joso-dezomeshiki-2027" in keys


def test_an_event_with_a_session_left_keeps_the_sessions_that_have_passed():
    before = {record.external_key: record.occurrences for record in published()}
    after = {record.external_key: record.occurrences for record in published(date(2027, 1, 10))}
    assert after["ami-chiran-kataribe-2027"] == before["ami-chiran-kataribe-2027"]


def test_every_published_entry_is_in_a_covered_city_and_a_known_category():
    for record in published():
        assert record.city_slug in CITIES, record.external_key
        assert record.category_slug in CATEGORIES, record.external_key


def test_no_entry_rests_on_a_site_whose_terms_do_not_allow_it():
    for record in published():
        host = urlsplit(record.official_url).hostname
        assert urlsplit(record.official_url).scheme in ("https", "http")
        assert not any(host == site or host.endswith("." + site) for site in SOURCES_WE_MAY_NOT_USE), (
            record.external_key
        )


def test_no_entry_was_already_over_when_it_was_written():
    for record in published():
        assert max(o.ends_on for o in record.occurrences) >= FIRST_DAY, record.external_key


def test_summaries_are_short_sentences_that_do_not_say_what_is_unknown():
    for record in published():
        sentences = [text for text in record.summary.split("。") if text]
        assert all(len(text) < MAX_SENTENCE_CHARS for text in sentences), record.external_key
        assert not any(word in record.summary for word in ("不明", "記載がありません", "記載なし")), record.external_key


def test_is_free_only_when_no_price_is_written():
    for record in published():
        if record.is_free:
            assert "円" not in (record.fee_text or ""), record.external_key
