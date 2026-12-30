import json
import logging
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tests.test_moriya_facilities import FACILITY_HEADER, SPORTS_HEADER
from tests.test_parks import TSUKUBA_HEADER, workbook
from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.moriya_facilities import DATASET_PAGE, FACILITIES_URL, MORIYA_FACILITIES, SPORTS_URL
from tsukuba_pipeline.adapters.official_pages import DATA_FILE, HOSTS, parse_official_pages, with_official_pages
from tsukuba_pipeline.adapters.park_facilities import DATA_FILE as PARKS_FILE
from tsukuba_pipeline.adapters.park_facilities import parse_park_facilities
from tsukuba_pipeline.adapters.park_positions import park_positions
from tsukuba_pipeline.adapters.parks import MORIYA_PARKS, TSUKUBA_PARKS, TSUKUBA_PARKS_PAGE
from tsukuba_pipeline.adapters.sports_hours import DATA_FILE as HOURS_FILE
from tsukuba_pipeline.adapters.sports_hours import parse_sports_hours
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 28))
PARK_PAGE = "https://www.city.tsukuba.lg.jp/shisetsu/kouensports/kouen/1002817.html"
MORIYA_PARK_HEADER = ["№", "名称", "郵便番号", "住所", "備考"]


def entry(**overrides) -> dict:
    data = {
        "key": "さくら交通公園",
        "official_url": PARK_PAGE,
        "page_title": "さくら交通公園",
        "checked_at": "2026-12-28T00:55:00+09:00",
    }
    data.update(overrides)
    return data


def body(*entries: dict, source: str = "tsukuba-parks") -> bytes:
    return json.dumps({source: list(entries)}, ensure_ascii=False).encode()


def pages(*entries: dict):
    return parse_official_pages(body(*entries))["tsukuba-parks"]


def park(name: str = "さくら交通公園", **overrides) -> PlaceRecord:
    data = dict(kind="spot", external_key=f"近隣:{name}", source_url="https://a.jp/", name=name)
    return PlaceRecord(**{**data, **overrides})


def tsukuba(*names: str) -> dict[str, PlaceRecord]:
    checked = [facts.name for facts in parse_park_facilities(PARKS_FILE.read_bytes())]
    placed = [position.name for position in park_positions("tsukuba-parks")]
    listed = dict.fromkeys([*names, *checked, *placed])
    rows = [["近隣", number, name, "", None, 1, "桜", "吾妻四丁目", "3"] for number, name in enumerate(listed, 1)]
    sheet = workbook(TSUKUBA_HEADER, *rows)
    document = FetchResult(url=TSUKUBA_PARKS.url, status=200, content_type="x", body=sheet)
    return {record.name: record for record in TSUKUBA_PARKS.extract(document, CONTEXT) if record.name in names}


def moriya(url: str, header: list, *names: str) -> dict[str, PlaceRecord]:
    rows = [[number, name, "302-0100", "守谷市本町1", "0297", None] for number, name in enumerate(names, 1)]
    document = FetchResult(url=url, status=200, content_type="x", body=workbook(header, *rows))
    return {record.external_key: record for record in MORIYA_FACILITIES.extract(document, CONTEXT)}


def test_a_park_of_tsukuba_links_to_the_page_of_the_city_about_that_park():
    records = tsukuba("さくら交通公園", "中央公園", "洞峰公園")
    assert records["さくら交通公園"].official_url == PARK_PAGE
    assert records["洞峰公園"].official_url.endswith("/1002827.html")
    assert records["洞峰公園"].evidence == {"official_url": "洞峰公園"}
    assert records["中央公園"].official_url.endswith("/1002823.html")


def test_a_park_whose_facilities_were_checked_has_the_same_link_in_both_files_so_neither_can_send_people_elsewhere():
    listed = parse_official_pages(DATA_FILE.read_bytes())["tsukuba-parks"].values()
    linked = {page.key: page.official_url for page in listed}
    checked = {facts.name: facts.official_url for facts in parse_park_facilities(PARKS_FILE.read_bytes())}
    assert {name: linked[name] for name in checked} == checked


def test_a_park_without_a_page_of_its_own_keeps_no_link_even_when_another_park_has_a_similar_name():
    records = tsukuba("桜ニュータウン中央公園", "竹園公園", "竹園西公園")
    assert [record.official_url for record in records.values()] == [None, None, None]


def test_a_park_of_moriya_links_to_its_page_and_never_to_the_page_of_a_park_of_the_same_name_in_tsukuba():
    rows = [[1, "立沢公園", "302", "守谷市久保ケ丘", "広場"], [2, "さくら公園", "302", "守谷市本町", "広場"]]
    rows += [[3, position.name, "302", "守谷市本町", "広場"] for position in park_positions("moriya-parks")]
    sheet = workbook(MORIYA_PARK_HEADER, *rows)
    document = FetchResult(url=MORIYA_PARKS.url, status=200, content_type="x", body=sheet)
    tatsuzawa, sakura, *_ = MORIYA_PARKS.extract(document, CONTEXT)
    assert tatsuzawa.official_url.endswith("/1004288/1004289.html")
    assert sakura.official_url is None


def moriya_names_with_checked_hours(kind: str) -> list[str]:
    hours = parse_sports_hours(HOURS_FILE.read_bytes())["moriya"]
    return [key.removeprefix(kind) for key in hours if key.startswith(kind)]


def test_a_community_center_of_moriya_links_to_its_page_though_the_page_uses_its_nickname():
    facilities = moriya(FACILITIES_URL, FACILITY_HEADER, *moriya_names_with_checked_hours("facility:"))
    assert facilities["facility:中央公民館"].official_url.endswith("/1004236/1004237.html")
    assert facilities["facility:中央公民館"].evidence["official_url"] == "もりりん中央（中央公民館）"


def test_a_sports_park_whose_only_page_is_about_its_lawn_gets_no_link_because_the_page_covers_a_part_of_the_place():
    sports = moriya(SPORTS_URL, SPORTS_HEADER, "大利根運動公園", *moriya_names_with_checked_hours("sports:"))
    assert sports["sports:大利根運動公園"].official_url is None


def test_names_match_whatever_their_spaces_and_the_width_of_their_brackets_are():
    [record] = with_official_pages(
        [park("赤塚公園 （県営）")], pages(entry(key="赤塚公園(県営)", page_title="赤塚公園（県営）"))
    )
    assert record.official_url == PARK_PAGE


def test_checking_a_link_is_not_checking_the_hours_so_the_verified_time_stays_as_it_was():
    [record] = with_official_pages([park()], pages(entry()))
    assert (record.official_url, record.verified_at) == (PARK_PAGE, None)
    seen = datetime(2026, 12, 1, tzinfo=UTC)
    [record] = with_official_pages([park(verified_at=seen)], pages(entry()))
    assert record.verified_at == seen


def test_a_link_a_place_already_has_from_the_checked_hours_wins_because_its_hours_were_read_on_that_page():
    own = park(official_url="https://www.doho-park.com/", evidence={"hours_text": "9時から"})
    assert with_official_pages([own], pages(entry())) == [own]


def test_a_place_the_list_no_longer_names_is_skipped_with_a_warning_so_the_other_places_are_still_updated(caplog):
    with caplog.at_level(logging.WARNING):
        [record] = with_official_pages([park()], pages(entry(), entry(**gone())))
    assert record.official_url == PARK_PAGE
    assert "なくなった公園" in caplog.text and "さくら交通公園" not in caplog.text


def test_two_places_of_the_same_name_both_stay_without_a_link_because_the_page_could_be_about_either(caplog):
    with caplog.at_level(logging.WARNING):
        records = with_official_pages([park(), park(external_key="地区:9")], pages(entry()))
    assert [record.official_url for record in records] == [None, None]
    assert "さくら交通公園" in caplog.text


def test_each_spreadsheet_of_moriya_is_matched_only_with_its_own_places_so_no_needless_warning_is_written(caplog):
    listed = parse_official_pages(DATA_FILE.read_bytes())["moriya-facilities"]
    names = [key.removeprefix("facility:") for key in listed if key.startswith("facility:")]
    with caplog.at_level(logging.WARNING):
        records = moriya(FACILITIES_URL, FACILITY_HEADER, *names)
    assert all(record.official_url for record in records.values())
    assert caplog.text == ""


def gone() -> dict:
    return {"key": "なくなった公園", "page_title": "なくなった公園", "official_url": PARK_PAGE.replace("2817", "2818")}


@pytest.mark.parametrize("missing", ["key", "official_url", "page_title", "checked_at"])
def test_refuses_an_entry_that_cannot_be_traced(missing):
    data = entry()
    del data[missing]
    with pytest.raises(ValueError):
        parse_official_pages(body(data))


@pytest.mark.parametrize(
    "url",
    [
        "http://www.city.tsukuba.lg.jp/shisetsu/kouensports/kouen/1002817.html",
        "https://www.city.moriya.ibaraki.jp/shisetsu/kouensports/kouen/1002817.html",
        "https://www.city.tsukuba.lg.jp.example.com/kouen/1002817.html",
        "https://tsukuba-about.com/spots/1002817.html",
        "https://www.city.tsukuba.lg.jp/shisetsu/kouensports/kouen/index.html",
        "https://www.city.tsukuba.lg.jp/shisetsu/kouensports/kouen/",
        "https://www.city.tsukuba.lg.jp/material/files/group/131/kouen.pdf",
        "https://www.city.tsukuba.lg.jp/material/files/group/131/kouen-ichiran.xlsx",
    ],
)
def test_refuses_an_address_that_is_not_a_secure_page_of_that_city_about_one_place(url):
    with pytest.raises(ValueError):
        parse_official_pages(body(entry(official_url=url)))


def test_refuses_a_page_whose_title_does_not_name_the_place():
    with pytest.raises(ValueError):
        parse_official_pages(body(entry(page_title="洞峰公園")))


def test_refuses_one_page_for_two_places_since_a_page_about_several_places_does_not_say_which_one_is_meant():
    with pytest.raises(ValueError):
        parse_official_pages(body(entry(), entry(key="交通公園")))


def test_refuses_a_misspelled_field_a_repeated_place_an_unknown_source_and_a_wrong_time_of_checking():
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    again = entry(key="さくら 交通公園", official_url=PARK_PAGE.replace("2817", "2818"))
    for entries in (
        [entry(note="x")],
        [entry(), again],
        [entry(checked_at=tomorrow)],
        [entry(checked_at="2026-12-28T00:55:00")],
    ):
        with pytest.raises(ValueError):
            parse_official_pages(body(*entries))
    with pytest.raises(ValueError):
        parse_official_pages(body(entry(), source="tsuchiura-parks"))


def test_no_place_links_to_the_page_of_the_dataset_it_was_taken_from():
    listed = parse_official_pages(DATA_FILE.read_bytes())
    assert set(listed) == set(HOSTS)
    urls = [page.official_url for checked in listed.values() for page in checked.values()]
    assert not {DATASET_PAGE, TSUKUBA_PARKS_PAGE} & set(urls)
    assert all(urlsplit(url).path.startswith("/shisetsu/") for url in urls)
