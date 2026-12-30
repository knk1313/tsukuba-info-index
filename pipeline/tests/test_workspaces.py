import json
import re
from dataclasses import replace
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.venues import VENUES
from tsukuba_pipeline.adapters.workspaces import WORKSPACES, parse_workspaces
from tsukuba_pipeline.dedupe import match_venue
from tsukuba_pipeline.registry import RULE_ADAPTERS

CONTEXT = ExtractContext(today=date(2026, 12, 23))
RESERVATION_SITES = ("instabase.jp", "spacemarket.com", "coworking-japan.org", "co-co-po.com")


def entry(**overrides) -> dict:
    data = {
        "key": "example",
        "checked_at": "2026-12-23T10:00:00+09:00",
        "name": "テスト作業室",
        "city_slug": "tsukuba",
        "category_slug": "coworking",
        "address": "茨城県つくば市1",
        "official_url": "https://example.com/",
        "evidence": {"address": "つくば市1"},
    }
    data.update(overrides)
    return data


def body(*entries: dict) -> bytes:
    return json.dumps(list(entries), ensure_ascii=False).encode()


def published():
    [document] = WORKSPACES.fetch(None)
    return WORKSPACES.extract(document, CONTEXT)


def test_is_registered_as_a_source_that_needs_no_ai():
    assert RULE_ADAPTERS["workspaces"] is WORKSPACES


def test_reads_the_list_kept_in_the_repository_and_sends_no_request():
    [document] = WORKSPACES.fetch(None)
    assert document.status == 200
    assert json.loads(document.body)


def test_carries_the_time_a_person_or_an_agent_looked_at_the_official_site_as_the_verified_time():
    [record] = parse_workspaces(body(entry()))
    assert record.verified_at == datetime(2026, 12, 23, 1, 0, tzinfo=UTC)


def test_links_the_official_page_as_the_source_of_each_place():
    [record] = parse_workspaces(body(entry(official_url="https://example.com/room")))
    assert record.source_url == record.official_url == "https://example.com/room"


@pytest.mark.parametrize("missing", ["checked_at", "official_url", "evidence", "address", "city_slug", "category_slug"])
def test_refuses_an_entry_without_what_is_needed_to_trace_or_publish_it(missing):
    data = entry()
    del data[missing]
    with pytest.raises((KeyError, ValueError)):
        parse_workspaces(body(data))


def test_refuses_a_misspelled_field_instead_of_dropping_the_fact_silently():
    with pytest.raises(ValueError):
        parse_workspaces(body(entry(hour_text="9:00〜17:00")))


def test_refuses_a_checked_time_without_a_time_zone():
    with pytest.raises(ValueError):
        parse_workspaces(body(entry(checked_at="2026-12-23T10:00:00")))


def test_refuses_a_checked_time_in_the_future_because_a_verified_time_never_moves_back_once_stored():
    now = datetime(2026, 12, 23, 1, 0, tzinfo=UTC)
    [at_the_limit] = parse_workspaces(body(entry(checked_at="2026-12-23T10:00:00+09:00")), now)
    assert at_the_limit.verified_at == now
    with pytest.raises(ValueError, match="example"):
        parse_workspaces(body(entry(checked_at="2026-12-23T10:00:01+09:00")), now)


def test_the_import_itself_compares_the_checked_time_with_the_real_clock():
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    [document] = WORKSPACES.fetch(None)
    with pytest.raises(ValueError):
        WORKSPACES.extract(replace(document, body=body(entry(checked_at=tomorrow))), CONTEXT)


def test_refuses_two_entries_with_the_same_key():
    with pytest.raises(ValueError):
        parse_workspaces(body(entry(), entry(name="別の作業室")))


def test_every_listed_place_can_be_published_without_a_review_and_has_its_own_key():
    records = published()
    assert all(record.kind == "workspace" and record.missing_required() == [] for record in records)
    assert len({record.external_key for record in records}) == len(records)


def test_every_listed_place_is_backed_by_the_operator_and_never_by_a_reservation_site():
    for record in published():
        host = urlsplit(record.official_url).hostname
        assert not any(host.endswith(site) for site in RESERVATION_SITES), record.name


def test_leaves_out_an_amenity_the_official_page_does_not_mention_instead_of_guessing_no():
    by_key = {record.external_key: record for record in published()}
    assert "power" not in by_key["tsuchiura-library-study-room"].amenities
    assert by_key["tsukuba-library-study-room"].amenities["power"] == "no"


def test_wifi_that_is_out_of_order_counts_as_none_and_the_page_says_why_so_nobody_goes_there_for_it():
    by_key = {record.external_key: record for record in published()}
    library = by_key["ryugasaki-library-study-room"]
    assert library.amenities["wifi"] == "no"
    assert "Wi-Fiは不具合" in library.conditions_text


def test_covers_ushiku_and_ryugasaki_as_well():
    assert {"ushiku", "ryugasaki"} <= {record.city_slug for record in published()}


def test_covers_the_libraries_of_shimotsuma_and_ami_whose_own_pages_open_a_room_for_study():
    by_key = {record.external_key: record for record in published()}
    shimotsuma, ami = by_key["shimotsuma-library-reading-room"], by_key["ami-library-study-room"]
    assert (shimotsuma.city_slug, ami.city_slug) == ("shimotsuma", "ami")
    assert "自習室としても開放" in shimotsuma.evidence["category_slug"]
    assert "学習室としてご利用になれます" in ami.evidence["category_slug"]


def test_covers_the_places_of_joso_tsukubamirai_and_toride_whose_own_pages_say_people_can_study_there():
    by_key = {record.external_key: record for record in published()}
    for key, city, words in (
        ("joso-lifelong-learning-center-study-room", "joso", "自習や学習の場として"),
        ("tsukubamirai-library-study-room", "tsukubamirai", "学習室として開放"),
        ("fujishiro-library-study-seats", "toride", "勉強できる席があります"),
        ("togashira-community-center-library-study-seats", "toride", "勉強できる席があります"),
    ):
        assert by_key[key].city_slug == city
        assert words in by_key[key].evidence["category_slug"]


def test_does_not_call_seats_a_study_room_where_the_library_says_it_has_none():
    by_key = {record.external_key: record for record in published()}
    for key in ("fujishiro-library-study-seats", "togashira-community-center-library-study-seats"):
        assert by_key[key].name.endswith("勉強できる席")
        assert by_key[key].conditions_text.startswith("学習室はなく")


def test_a_room_only_for_students_of_the_city_says_so_in_the_hours_too_because_the_list_does_not_show_the_conditions():
    by_key = {record.external_key: record for record in published()}
    joso = by_key["joso-lifelong-learning-center-study-room"]
    assert joso.hours_text.startswith("市内に住むか通学する中学生")
    assert "中学生と高校生だけ" in joso.conditions_text


def test_every_new_year_closing_has_its_dates_because_the_list_cannot_say_a_place_is_closed_without_them():
    for record in published():
        assert not re.search("年末年始(?!（12月|のため休館。)", record.closed_days_text or ""), record.name


def test_a_day_only_members_may_come_counts_as_closed_because_the_hours_of_the_list_are_for_everyone():
    space = {record.external_key: record for record in published()}["via-at-tsukuba"]
    assert space.closed_days_text == "祝日、夏季、年末年始（12月29日〜1月3日）"
    assert "29日は9:30-18:00コワーキング会員限定" in space.evidence["closed_days_text"]


def test_the_study_room_of_the_ushiku_clean_center_names_who_may_use_it_in_the_hours_since_the_list_hides_conditions():
    by_key = {record.external_key: record for record in published()}
    room = by_key["ushiku-clean-center-study-room"]
    assert room.hours_text == "市内に住むか通勤・通学する人 9:00〜16:30"
    assert (room.is_free, room.closed_days_text) == (True, "月曜日、祝日、年末年始（12月29日〜1月3日）")
    assert "学習室を設置しました" in room.evidence["category_slug"]
    assert all("在住・在勤・在学" in room.evidence[field] for field in ("hours_text", "conditions_text"))


@pytest.mark.parametrize(
    ("key", "top_page"),
    [
        ("shimotsuma-library-reading-room", "https://www.city.shimotsuma.lg.jp/"),
        ("ami-library-study-room", "https://www.town.ami.lg.jp/"),
        ("joso-lifelong-learning-center-study-room", "https://www.city.joso.lg.jp/"),
        ("tsukubamirai-library-study-room", "https://lib.city.tsukubamirai.lg.jp/"),
    ],
)
def test_links_the_top_page_where_the_site_asks_for_it_and_keeps_the_page_that_was_read_in_every_piece_of_evidence(
    key, top_page
):
    [record] = [record for record in published() if record.external_key == key]
    assert record.source_url == record.official_url == top_page
    for words in record.evidence.values():
        page, _, quote = words.partition(" ")
        assert page.startswith(top_page) and page != top_page and quote


@pytest.mark.parametrize("key", ["fujishiro-library-study-seats", "togashira-community-center-library-study-seats"])
def test_links_the_top_page_of_the_toride_library_whose_address_is_not_the_root_of_the_site(key):
    [record] = [record for record in published() if record.external_key == key]
    assert record.source_url == record.official_url == "https://www.toride-toshokan.jp/toshow/asp/index.aspx"
    for field, words in record.evidence.items():
        page, _, quote = words.partition(" ")
        site = (
            "www.city.toride.ibaraki.jp/toshokan"
            if field == "closed_days_text"
            else "www.toride-toshokan.jp/toshow/html"
        )
        assert page.startswith(f"https://{site}/") and quote


@pytest.mark.parametrize(
    "venue",
    [
        "阿見町立図書館",
        "阿見町立図書館 視聴覚室",
        "下妻市立図書館 映像ホール",
        "常総市生涯学習センター",
        "常総市生涯学習センター 多目的ホール",
        "つくばみらい市立図書館",
        "つくばみらい市立図書館 本館",
        "常陽建設ふじしろ図書館",
        "戸頭公民館",
        "牛久クリーンセンター",
        "牛久クリーンセンター リサイクルプラザ",
    ],
)
def test_an_event_at_a_building_is_not_linked_to_the_place_for_study_inside_it(venue):
    cities = ("ami", "shimotsuma", "joso", "tsukubamirai", "toride", "ushiku")
    rooms = [(record.external_key, record.name) for record in published() if record.city_slug in cities]
    assert match_venue(venue, rooms) is None


def test_leaves_out_a_study_corner_the_city_describes_only_for_the_months_its_library_is_closed():
    assert "もりりん中央" not in " ".join(record.name for record in published())


def test_leaves_out_places_that_are_closing_closed_for_works_or_forbid_reuse_of_their_site():
    names = " ".join(record.name for record in published())
    for name in ("StartupSide Moriya", "守谷中央図書館", "県南生涯学習センター"):
        assert name not in names


def test_says_who_may_use_a_place_that_is_not_open_to_everyone():
    by_key = {record.external_key: record for record in published()}
    assert "高校生" in by_key["tsukuba-capio-study-space"].conditions_text
    assert "スタートアップ" in by_key["tsukuba-startup-park"].conditions_text


def test_the_source_is_a_hand_checked_list_and_not_open_data():
    spec = WORKSPACES.spec
    assert (spec.fetch_method, spec.open_data, spec.commercial_use) == ("manual", False, "allowed")


@pytest.mark.parametrize(
    ("key", "days"),
    [
        ("shimotsuma-library-reading-room", "2026年12月27日〜2027年1月5日は年末年始のため休館。"),
        ("shimotsuma-library-reading-room", "、1月12日、"),
        ("tsukuba-capio-study-space", "年末年始（12月29日〜1月3日）、1月10日、1月18日。"),
        ("tsukubamirai-library-study-room", "12月29日〜1月4日、1月18日〜22日、"),
        ("hitachino-refre-free-space", "12月29日〜1月3日、2月11日"),
    ],
)
def test_a_study_place_names_the_days_this_winter_when_its_calendar_says_it_is_closed(key, days):
    by_key = {record.external_key: record for record in published()}
    assert days in by_key[key].closed_days_text


def test_the_study_rooms_of_the_two_libraries_of_ryugasaki_say_which_days_of_the_new_year_they_close_early():
    by_key = {record.external_key: record for record in published()}
    assert "1階 9:30〜13:00、13:30〜19:30（12月31日は17:00まで）。" in by_key["ryugasaki-library-study-room"].hours_text
    assert by_key["tatsunoko-library-telework-space"].hours_text.endswith("（入れ替え制。1月1日・2日は19:00まで）")


def test_the_study_room_of_toride_is_only_for_people_who_can_show_a_library_card():
    room = {record.external_key: record for record in published()}["toride-library-study-room"]
    assert room.reservation_text == "1階カウンターで利用カードを見せる"
    assert "取手市に住むか通勤・通学する人と我孫子市民" in room.conditions_text
    assert "ノートパソコンを使えるのは17席" in room.conditions_text


def test_a_library_and_the_study_room_inside_it_close_on_the_same_days_this_winter():
    libraries = {r.external_key: r for document in VENUES.fetch(None) for r in VENUES.extract(document, CONTEXT)}
    [room] = [record for record in published() if record.external_key == "shimotsuma-library-reading-room"]
    notice = room.closed_days_text.split("。")[0]
    assert libraries["shimotsuma-library"].closed_days_text.split("。")[0] == notice
