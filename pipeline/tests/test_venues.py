import json
from datetime import UTC, date, datetime
from urllib.parse import urlsplit

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.venues import VENUES, parse_venues
from tsukuba_pipeline.adapters.workspaces import WORKSPACES
from tsukuba_pipeline.dedupe import match_venue
from tsukuba_pipeline.registry import RULE_ADAPTERS

CONTEXT = ExtractContext(today=date(2026, 12, 27))
OFFICIAL_HOSTS = {
    "tsukuba": {"www.city.tsukuba.lg.jp"},
    "moriya": {"www.city.moriya.ibaraki.jp"},
    "ami": {"www.town.ami.lg.jp"},
    "ushiku": {"www.city.ushiku.lg.jp", "library.city.ushiku.ibaraki.jp"},
    "ryugasaki": {
        "www.city.ryugasaki.ibaraki.jp",
        "tosyo.city.ryugasaki.ibaraki.jp",
        "information.konamisportsclub.jp",
        "www.ryugasaki-rink.jp",
        "www.ryubun.org",
        "www.ryureki.org",
        "www.ryu-shakyo.jp",
    },
    "toride": {"www.city.toride.ibaraki.jp"},
    "shimotsuma": {"www.city.shimotsuma.lg.jp", "hotlandkinu.com"},
}
WHOLE_CITIES = ("ryugasaki", "shimotsuma", "toride", "ushiku")


def published():
    return [record for document in VENUES.fetch(None) for record in VENUES.extract(document, CONTEXT)]


def venue(key: str):
    [record] = [record for record in published() if record.external_key == key]
    return record


def venues_in(city_slug: str) -> list[tuple[str, str]]:
    return [(record.external_key, record.name) for record in published() if record.city_slug == city_slug]


def test_is_registered_as_a_hand_checked_source_that_needs_no_ai():
    assert RULE_ADAPTERS["venues"] is VENUES
    spec = VENUES.spec
    assert (spec.fetch_method, spec.open_data, spec.commercial_use) == ("manual", False, "allowed")


def test_every_venue_is_a_facility_that_can_be_published_and_is_backed_by_the_site_of_its_municipality_or_operator():
    for record in published():
        assert record.kind == "facility"
        assert record.missing_required() == []
        assert urlsplit(record.official_url).hostname in OFFICIAL_HOSTS[record.city_slug], record.name
        assert record.verified_at <= datetime.now(UTC)


def test_each_whole_city_is_a_document_of_its_own_so_that_editing_one_city_does_not_read_the_others_again():
    documents = {document.url: VENUES.extract(document, CONTEXT) for document in VENUES.fetch(None)}
    page = "https://tsukuba-about.com/facilities"
    assert list(documents) == [page, *(f"{page}#{city}" for city in WHOLE_CITIES)]
    for city in WHOLE_CITIES:
        assert {record.city_slug for record in documents[f"{page}#{city}"]} == {city}
    assert {record.city_slug for record in documents[page]}.isdisjoint(WHOLE_CITIES)


def test_a_key_is_used_once_across_the_documents_since_they_share_one_source():
    keys = [record.external_key for record in published()]
    assert len(keys) == len(set(keys))


def test_a_name_is_used_once_in_a_city_since_an_event_could_not_tell_two_of_them_apart():
    names = [(record.city_slug, record.name) for record in published()]
    assert len(names) == len(set(names))


def test_an_address_begins_with_the_prefecture_and_the_municipality_so_that_it_can_be_placed_on_the_map():
    prefixes = {"ryugasaki": "龍ケ崎市", "shimotsuma": "下妻市", "toride": "取手市", "ushiku": "牛久市"}
    for record in published():
        if record.city_slug in prefixes:
            assert record.address.startswith(f"茨城県{prefixes[record.city_slug]}"), record.name


def test_follows_the_same_rules_as_the_workspaces_for_entries_that_cannot_be_traced():
    entry = json.loads(VENUES.fetch(None)[0].body)[0]
    del entry["evidence"]
    with pytest.raises(ValueError):
        parse_venues(json.dumps([entry]).encode())


@pytest.mark.parametrize(
    ("city", "venue", "key"),
    [
        ("tsukuba", "つくば市立中央図書館", "tsukuba-central-library"),
        ("tsukuba", "つくばカピオホール", "tsukuba-capio"),
        ("tsukuba", "ノバホール", "nova-hall"),
        ("tsukuba", "つくば美術館2階アルスホール", "ars-hall"),
        ("tsukuba", "つくば市役所コミュニティ棟1階会議室1・2", "tsukuba-city-hall-community"),
        ("tsukuba", "大穂保健センター", "oho-health-center"),
        ("tsukuba", "大穂交流センター", "oho-exchange-center"),
        ("moriya", "保健センター（守谷市本町631番地の1）", "moriya-health-center"),
        ("moriya", "市民ギャラリー[守谷市市民交流プラザ]", "moriya-citizens-plaza"),
        ("moriya", "国際交流研修センター（ログハウス） 大ホール", "moriya-log-house"),
        ("moriya", "モリヤガーレ 多目的ホール", "moriya-garre"),
        ("ami", "総合保健福祉会館「さわやかセンター」", "ami-health-welfare-center"),
        ("ushiku", "中央生涯学習センター 大講座室", "ushiku-chuo-shogai-gakushu-center"),
        ("ushiku", "牛久市立中央図書館 2階視聴覚室", "ushiku-central-library"),
        ("ushiku", "エスカード生涯学習センター 第1講座室", "ushiku-escard-shogai-gakushu-center"),
        ("ushiku", "エスカードホール", "ushiku-escard-shogai-gakushu-center"),
        ("ushiku", "牛久自然観察の森 ネイチャーセンター", "ushiku-shizen-kansatsu-no-mori"),
        ("ryugasaki", "大昭ホール龍ケ崎 小ホール", "ryugasaki-culture-hall"),
        ("ryugasaki", "ニューライフアリーナ龍ケ崎 メインアリーナ", "ryugasaki-newlife-arena"),
        ("ryugasaki", "市民活動センター 2階大会議室", "ryugasaki-citizens-activity-center"),
        ("ryugasaki", "龍ケ崎市歴史民俗資料館 2階多目的室", "ryugasaki-history-museum"),
        ("toride", "ニチガス取手ウェルネスプラザ 多目的ホール", "toride-wellness-plaza"),
        ("toride", "かたらいの郷", "toride-kataraino-sato"),
        ("toride", "取手市民会館", "toride-shimin-kaikan"),
        ("shimotsuma", "千代川公民館ホール", "shimotsuma-chiyokawa-kominkan"),
        ("shimotsuma", "下妻市立図書館 2階 映像ホール", "shimotsuma-library"),
        ("shimotsuma", "下妻市ふるさと博物館 エントランスホール", "shimotsuma-furusato-museum"),
    ],
)
def test_the_way_events_write_a_venue_leads_to_the_registered_facility(city, venue, key):
    assert match_venue(venue, venues_in(city)) == key


@pytest.mark.parametrize(
    ("city", "venue", "key"),
    [
        ("ryugasaki", "たつのこアリーナ", "ryugasaki-newlife-arena"),
        ("ryugasaki", "たつのこスタジアム", "ryugasaki-tokiwa-stadium"),
        ("ryugasaki", "龍ケ崎市文化会館 大ホール", "ryugasaki-culture-hall"),
        ("shimotsuma", "下妻総合体育館", "shimotsuma-general-gymnasium"),
        ("shimotsuma", "粉クリ・ドームしもつま", "shimotsuma-konakuri-dome"),
        ("toride", "取手グリーンスポーツセンター 総合体育館", "toride-green-sports-center"),
        ("toride", "藤代スポーツセンター", "toride-fujishiro-sports-center"),
        ("toride", "ふじしろ図書館 集会室", "toride-fujishiro-library"),
        ("toride", "取手ウェルネスプラザ", "toride-wellness-plaza"),
    ],
)
def test_the_name_a_facility_had_before_its_naming_rights_were_sold_still_leads_to_it(city, venue, key):
    assert match_venue(venue, venues_in(city)) == key


@pytest.mark.parametrize(
    ("city", "venue"),
    [
        ("toride", "取手市民会館（式典）、取手緑地運動公園（消防演技）"),
        ("ryugasaki", "AIメカテックフィールド龍ケ崎（たつのこフィールド）、龍ヶ岡公園特設コース"),
        ("ryugasaki", "龍ヶ岡公園"),
        ("ushiku", "茨城トヨタスポーツパークうしく（牛久運動公園）"),
        ("toride", "取手駅市民ギャラリー（取手駅東西連絡地下通路内）"),
    ],
)
def test_a_place_not_listed_a_whole_park_or_two_places_at_once_is_not_taken_for_one_facility(city, venue):
    assert match_venue(venue, venues_in(city)) is None


@pytest.mark.parametrize(
    ("city", "ending", "count"),
    [("ryugasaki", "コミュニティセンター", 13), ("toride", "公民館", 13), ("shimotsuma", "市民センター", 4)],
)
def test_covers_every_community_center_of_the_whole_cities(city, ending, count):
    assert len([name for _, name in venues_in(city) if name.endswith(ending)]) == count


def test_a_facility_said_to_be_free_is_marked_free_so_that_its_page_shows_it():
    for record in published():
        if record.fee_text == "無料":
            assert record.is_free is True, record.name


def test_a_library_that_is_also_a_study_place_says_the_same_about_its_wifi_on_both_pages():
    [document] = WORKSPACES.fetch(None)
    spaces = {record.external_key: record for record in WORKSPACES.extract(document, CONTEXT)}
    assert spaces["ryugasaki-library-study-room"].amenities["wifi"] == "no"
    assert venue("ryugasaki-central-library").amenities["wifi"] == "no"


def test_leaves_out_a_center_that_is_partly_closed_for_works_with_no_end_date():
    assert "牛久市総合福祉センター" not in [name for _, name in venues_in("ushiku")]


@pytest.mark.parametrize(
    "key",
    [
        "ryugasaki-tatsunoko-library",
        "shimotsuma-daiho-kominkan",
        "shimotsuma-kamitsuma-center",
        "shimotsuma-takasai-center",
        "shimotsuma-tobanoe-center",
        "shimotsuma-toyokami-center",
    ],
)
def test_leaves_the_closed_days_empty_when_no_official_page_states_them(key):
    assert venue(key).closed_days_text is None


def test_leaves_the_fee_of_the_tennis_courts_of_ryugasaki_empty_since_the_page_may_show_the_price_before_a_revision():
    keys = [key for key, name in venues_in("ryugasaki") if name.endswith("テニスコート")]
    assert len(keys) == 3
    assert {venue(key).fee_text for key in keys} == {None}


def test_the_library_room_in_four_community_centers_of_tsukuba_closes_on_days_the_center_itself_is_open():
    by_key = {record.external_key: record for record in published()}
    rooms = {key for key, record in by_key.items() if (record.conditions_text or "").startswith("図書室は")}
    assert rooms == {f"{name}-exchange-center" for name in ("tsukuba", "yatabe", "onogawa", "kukizaki")}
    for key in rooms:
        assert by_key[key].conditions_text == (
            "図書室は、火〜金曜日 9:30〜19:00、土・日曜日と祝日 9:30〜17:00。"
            "月曜日（祝日の場合は原則翌日）と12月28日〜1月4日は休み"
        )
        assert (
            "https://www.city.tsukuba.lg.jp/library/information/index.html" in by_key[key].evidence["conditions_text"]
        )


def test_covers_all_sixteen_community_centers_of_tsukuba():
    names = [name for _, name in venues_in("tsukuba") if name.endswith("交流センター")]
    assert len(names) == len(set(names)) == 16


def test_hours_written_with_an_obvious_slip_on_the_official_page_say_what_was_read_in_the_evidence():
    by_key = {record.external_key: record for record in published()}
    assert "午前9時分から午後4時" in by_key["moriya-health-center"].evidence["hours_text"]


def test_takes_the_closed_days_the_page_of_the_city_leaves_blank_from_the_site_of_the_foundation_that_runs_the_hall():
    capio = {record.external_key: record for record in published()}["tsukuba-capio"]
    assert capio.closed_days_text == "年末年始（12月29日〜1月3日）、1月18日、臨時休館日"
    assert "https://www.tcf.or.jp/" in capio.evidence["closed_days_text"]


def test_dates_the_new_year_closing_of_the_health_center_and_says_in_the_hours_that_its_rooms_are_let_on_weekends():
    center = {record.external_key: record for record in published()}["moriya-health-center"]
    assert center.closed_days_text == "土曜日、日曜日、祝日、年末年始（12月29日〜1月3日）"
    assert center.hours_text == "9:00〜16:00（貸館は土・日曜日も含めて9:00〜21:00）"


def test_a_library_that_opens_a_day_later_than_its_rules_say_this_new_year_gives_the_dates_of_its_calendar_first():
    library = venue("shimotsuma-library")
    assert library.closed_days_text.startswith("2026年12月27日〜2027年1月5日は年末年始のため休館。月曜日")
    assert "https://www.ik.licsre-saas.jp/shimotsuma/" in library.evidence["closed_days_text"]


def test_a_branch_library_that_opens_on_the_first_days_of_the_year_says_it_closes_an_hour_earlier():
    assert venue("ryugasaki-tatsunoko-library").hours_text == "10:00〜20:00（1月1日・2日は19:00まで）"


def test_a_building_without_power_for_a_day_counts_that_day_as_closed():
    assert venue("ushiku-hitachino-refre-plaza").closed_days_text.startswith("年末年始（12月29日〜1月3日）、2月11日。")
