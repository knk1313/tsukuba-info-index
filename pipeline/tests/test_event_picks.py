import json
import re
from datetime import UTC, date, datetime, time, timedelta
from urllib.parse import urlsplit

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_picks import EVENT_PICKS, parse_picks
from tsukuba_pipeline.adapters.venues import VENUES
from tsukuba_pipeline.adapters.workspaces import WORKSPACES
from tsukuba_pipeline.dedupe import is_same_event, match_venue, normalize_address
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


def picked(key: str):
    [record] = [record for record in published() if record.external_key == key]
    return record


def open_days(record) -> set[date]:
    return {
        occurrence.starts_on + timedelta(days=passed)
        for occurrence in record.occurrences
        for passed in range((occurrence.ends_on - occurrence.starts_on).days + 1)
    }


@pytest.mark.parametrize(
    ("key", "first", "last", "closed"),
    [
        ("tsukuba-meguruten-2027", date(2027, 1, 7), date(2027, 1, 17), {date(2027, 1, 12)}),
        ("tsukuba-bunka-geijutsuten-2027", date(2027, 1, 19), date(2027, 1, 24), set()),
        ("ushiku-yacho-photo-2027", date(2027, 1, 9), date(2027, 1, 24), {date(2027, 1, 12), date(2027, 1, 18)}),
        ("tsuchiura-te-wo-tsunagu-2027", date(2027, 1, 22), date(2027, 1, 27), {date(2027, 1, 25)}),
        (
            "tsuchiura-patlabor-exhibition-2027",
            date(2027, 1, 22),
            date(2027, 2, 21),
            {date(2027, 1, 25), date(2027, 2, 1), date(2027, 2, 8), date(2027, 2, 15)},
        ),
        ("tsukuba-art-master-exhibition-2027", date(2027, 1, 26), date(2027, 2, 7), {date(2027, 2, 1)}),
        ("tsukuba-art-undergrad-exhibition-2027", date(2027, 2, 9), date(2027, 2, 21), {date(2027, 2, 15)}),
        (
            "shimotsuma-hina-2027",
            date(2027, 2, 2),
            date(2027, 3, 7),
            {date(2027, 2, day) for day in (8, 12, 15, 22, 24)} | {date(2027, 3, 1)},
        ),
        (
            "tsuchiura-museum-hataori-2027",
            date(2027, 2, 20),
            date(2027, 2, 28),
            {date(2027, 2, 22), date(2027, 2, 24)},
        ),
    ],
)
def test_a_short_exhibition_is_split_so_that_no_session_covers_a_day_the_place_is_closed(key, first, last, closed):
    days = {first + timedelta(days=passed) for passed in range((last - first).days + 1)}
    assert open_days(picked(key)) == days - closed


def test_an_exhibition_that_names_its_closed_days_is_split_only_when_it_lasts_up_to_five_weeks():
    wrong = {}
    for record in published():
        if not re.search("休館|休み", record.summary):
            continue
        lasts = (record.occurrences[-1].ends_on - record.occurrences[0].starts_on).days + 1
        if (len(record.occurrences) > 1) != (lasts <= 35):
            wrong[record.external_key] = (lasts, len(record.occurrences))
    assert wrong == {}


@pytest.mark.parametrize(
    ("key", "last", "closes"),
    [
        ("tsukuba-meguruten-2027", date(2027, 1, 17), time(12, 0)),
        ("tsukuba-bunka-geijutsuten-2027", date(2027, 1, 24), time(13, 0)),
        ("ushiku-yacho-photo-2027", date(2027, 1, 24), time(14, 0)),
        ("tsuchiura-te-wo-tsunagu-2027", date(2027, 1, 27), time(12, 0)),
        ("toride-koi-no-gajuku-2027", date(2027, 4, 7), time(16, 0)),
        ("toride-fujishiro-shayukai-2027", date(2027, 4, 28), time(16, 0)),
    ],
)
def test_a_last_day_that_closes_early_is_a_session_of_its_own(key, last, closes):
    [occurrence] = [o for o in picked(key).occurrences if o.ends_on == last]
    assert (occurrence.starts_on, occurrence.end_time) == (last, closes)


def test_a_market_held_every_month_is_one_entry_so_that_its_page_lives_on_after_each_month():
    markets = [record for record in published() if record.name == "つくば蚤の市"]
    assert [record.external_key for record in markets] == ["tonarie-nominoichi-2027-01"]
    assert sorted({(o.starts_on.month, o.starts_on.day) for o in markets[0].occurrences}) == [
        (1, 16),
        (1, 17),
        (2, 20),
        (2, 21),
        (3, 20),
        (3, 21),
        (4, 10),
        (4, 11),
    ]


def test_a_market_whose_page_gives_two_closing_times_has_only_the_opening_time():
    assert {(o.start_time, o.end_time) for o in picked("ichinoya-kottoichi-2027").occurrences} == {(time(7, 0), None)}


@pytest.mark.parametrize(
    ("key", "opens"),
    [
        ("toride-minions-eiga-2027", "1月4日10時から"),
        ("toride-fukushi-charity-concert-2027", "1月5日から"),
        ("toride-shimin-musical-2027", "1月13日10時から"),
    ],
)
def test_a_show_whose_tickets_are_not_on_sale_yet_says_when_they_are(key, opens):
    assert opens in picked(key).summary


def test_an_exhibition_known_only_from_the_schedule_of_the_museum_says_that_it_may_change():
    assert "題や内容が変わることがあります" in picked("tsuchiura-museum-mizube-no-kaze-2027").summary


def test_an_event_of_a_shop_over_the_new_year_says_that_the_shop_is_open_and_when_since_people_search_for_that():
    event = picked("joso-michinoeki-nenmatsunenshi-2026")
    assert "道の駅は期間中も休まず9:00〜17:00に開きます（食堂とカフェは10:00〜16:00）" in event.summary
    for words in ("年末年始も休まず", "Open 9:00 ～ close 17:00", "Open 10:00 ～ close 16:00"):
        assert words in event.evidence["summary"]


def test_the_hours_of_the_shop_are_not_the_time_of_its_event_since_each_part_of_the_event_has_its_own_time():
    [occurrence] = picked("joso-michinoeki-nenmatsunenshi-2026").occurrences
    assert (occurrence.starts_on, occurrence.ends_on) == (date(2026, 12, 26), date(2027, 1, 3))
    assert (occurrence.start_time, occurrence.end_time) == (None, None)


@pytest.mark.parametrize(
    "key",
    [
        "toride-f-photographers-2027",
        "toride-suibokuga-ten-2027",
        "toride-kennan-shoten-2027",
        "toride-moeginokai-shashinten-2027",
    ],
)
def test_the_last_day_at_the_toride_gallery_has_no_closing_time_since_its_schedule_may_leave_out_an_early_close(key):
    *earlier, final = picked(key).occurrences
    assert earlier and all(o.end_time for o in earlier)
    assert (final.starts_on, final.start_time, final.end_time) == (final.ends_on, time(10, 0), None)


@pytest.mark.parametrize("key", ["tsukuba-art-master-exhibition-2027", "tsukuba-art-undergrad-exhibition-2027"])
def test_a_last_day_whose_closing_time_is_not_announced_has_only_the_opening_time(key):
    *earlier, final = picked(key).occurrences
    assert {(o.start_time, o.end_time) for o in earlier} == {(time(9, 30), time(17, 0))}
    assert (final.starts_on, final.start_time, final.end_time) == (final.ends_on, time(9, 30), None)


@pytest.mark.parametrize(
    ("key", "deadline"),
    [
        ("toride-shinshun-mahjong-2027", "1月9日"),
        ("joso-ai-mirai-2027", "1月15日"),
        ("toride-emp-indotetsugaku-2027", "1月15日"),
        ("moriya-jinseikaigi-rakugo-2027", "1月20日"),
        ("joso-rekishi-series36-bus-2027", "1月22日"),
        ("kasumigaura-marathon-2027", "1月25日"),
        ("kasumigaura-marathon-2027", "2月28日"),
        ("toride-emp-heiwa-2027", "1月26日"),
        ("kise-yacho-2027", "2月7日"),
        ("naro-science-cafe-50-2027", "2月15日"),
        ("tsuchiura-komonjo-2027", "2月19日"),
        ("ryugasaki-relay-marathon-2027", "2月19日"),
    ],
)
def test_a_deadline_on_the_official_page_is_in_the_summary(key, deadline):
    assert f"{deadline}まで" in picked(key).summary


def test_an_entry_held_at_a_place_on_the_site_gives_the_same_address_as_that_place():
    places = [
        record for document in VENUES.fetch(None) for record in VENUES.extract(document, ExtractContext(FIRST_DAY))
    ]
    wrong = {}
    for record in published():
        nearby = {place.external_key: place for place in places if place.city_slug == record.city_slug}
        found = match_venue(record.venue_name, [(key, place.name) for key, place in nearby.items()])
        if not found:
            continue
        ours, theirs = (normalize_address(address or "") for address in (record.address, nearby[found].address))
        if not ours or not (ours.startswith(theirs) or theirs.startswith(ours)):
            wrong[record.external_key] = (record.address, nearby[found].address)
    assert wrong == {}


def test_two_entries_in_the_same_building_give_the_same_address():
    buildings: dict[tuple[str, str], set[str | None]] = {}
    for record in published():
        building = re.split(r"[ （]", record.venue_name or "")[0]
        address = normalize_address(record.address) if record.address else None
        buildings.setdefault((record.city_slug, building), set()).add(address)
    assert {building: found for building, found in buildings.items() if len(found) > 1} == {}


def test_an_entry_in_a_building_that_has_a_workspace_gives_the_same_address_as_the_workspace():
    rooms = [
        record
        for document in WORKSPACES.fetch(None)
        for record in WORKSPACES.extract(document, ExtractContext(FIRST_DAY))
        if record.address and "アルカス土浦" in record.name + record.address
    ]
    [street] = {normalize_address(room.address.split(" ")[0]) for room in rooms}
    gallery = [
        record
        for record in published()
        if record.city_slug == "tsuchiura" and (record.venue_name or "").startswith("土浦市民ギャラリー")
    ]
    assert gallery
    assert {record.external_key: normalize_address(record.address or "") for record in gallery} == {
        record.external_key: street for record in gallery
    }


@pytest.mark.parametrize(
    ("key", "venue_name", "address"),
    [
        (
            "ryugasaki-dezomeshiki-2027",
            "龍ケ崎商店街大通り（消防車両パレード）、大昭ホール龍ケ崎（はしご乗り・式典）",
            "茨城県龍ケ崎市馴馬町2612番地",
        ),
        ("toride-dezomeshiki-2027", "取手市民会館（式典）、取手緑地運動公園（消防演技）", "取手市東一丁目1番5号"),
        (
            "tsuchiura-dezomeshiki-2027",
            "クラフトシビックホール土浦（式典）、川口運動公園周辺（梯子乗り・分列行進・一斉放水）",
            "茨城県土浦市東真鍋町2-6",
        ),
    ],
)
def test_an_entry_held_at_several_places_says_what_happens_at_each_and_gives_the_address_of_the_ceremony(
    key, venue_name, address
):
    assert (picked(key).venue_name, picked(key).address) == (venue_name, address)


def test_an_entry_that_starts_away_from_its_address_says_where_it_starts_in_the_summary():
    assert "9時から龍ケ崎商店街大通り" in picked("ryugasaki-dezomeshiki-2027").summary


def test_the_plum_festival_has_a_page_of_its_own_and_is_short_enough_for_the_lists_by_day_to_carry_it():
    event = picked("tsukuba-umematsuri-2027")
    [occurrence] = event.occurrences
    assert (occurrence.starts_on, occurrence.ends_on) == (date(2027, 2, 6), date(2027, 3, 7))
    assert (occurrence.ends_on - occurrence.starts_on).days <= 31
    assert (event.city_slug, event.category_slug) == ("tsukuba", "festival")


def test_the_plum_festival_says_what_may_change_its_days_and_that_the_cable_car_does_not_run():
    summary = picked("tsukuba-umematsuri-2027").summary
    assert "会期が変わることがあります" in summary
    assert "ケーブルカーは1月12日から2月19日まで運休" in summary


@pytest.mark.parametrize("name", ["筑波山梅まつり", "第54回筑波山梅まつり", "第54回 筑波山梅まつり"])
@pytest.mark.parametrize("venue", ["筑波山梅林", "筑波山梅林（沼田）", None])
def test_the_list_of_the_city_that_carries_the_plum_festival_later_finds_the_page_that_is_there(name, venue):
    event = picked("tsukuba-umematsuri-2027")
    assert is_same_event(name, event.name, venue, event.venue_name)
