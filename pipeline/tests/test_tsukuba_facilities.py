import io

import openpyxl
import pytest

from tsukuba_pipeline.adapters.tsukuba_facilities import (
    PAGES,
    TSUKUBA_FACILITIES,
    parse_tsukuba_facilities,
    spreadsheet_urls,
)
from tsukuba_pipeline.http import FetchResult


def workbook(*rows) -> bytes:
    book = openpyxl.Workbook()
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def one(*rows):
    [record] = parse_tsukuba_facilities(workbook(*rows))
    return record


def test_a_gymnasium_keeps_its_name_and_gets_what_it_has_where_to_apply_and_the_remark():
    record = one(
        [None, "施設名", "所在地", "施設の内容", "利用申込先", "電話番号", "備考"],
        [None, "洞峰公園体育館", "つくば市二の宮2-20", "アリーナ\n柔剣道場", "洞峰公園", "029-852-1432", "県営"],
    )
    assert (record.kind, record.category_slug, record.city_slug) == ("facility", "sports", "tsukuba")
    assert (record.name, record.address) == ("洞峰公園体育館", "茨城県つくば市二の宮2-20")
    assert record.summary == "アリーナ、柔剣道場"
    assert record.reservation_text == "申込先：洞峰公園"
    assert record.conditions_text == "県営"
    assert record.external_key == "gymnasium:洞峰公園体育館"


def test_a_tennis_court_in_a_park_is_named_after_the_park_and_the_court_so_it_is_not_taken_for_the_park_itself():
    record = one(
        [None, "施設名", "所在地", "コート", "面数", "照明", "利用申込先", "電話番号", "備考"],
        [
            None,
            "さくら運動公園",
            "つくば市金田1603",
            "ハード、クレー",
            "ハード２面\nクレー３面",
            "ハード：あり\nクレー：なし",
            "さくら運動公園",
            "029",
            None,
        ],
    )
    assert record.name == "さくら運動公園 テニスコート"
    assert record.summary == "コート：ハード、クレー。面数：ハード2面、クレー3面。照明：ハード:あり、クレー:なし"
    assert record.external_key == "tennis:さくら運動公園"


def test_a_tennis_court_whose_name_already_says_so_keeps_its_name():
    record = one(
        [None, "施設名", "所在地", "コート", "面数", "照明", "利用申込先", "電話番号", "備考"],
        [None, "豊里テニスコート", "つくば市高野1197-20", "人工芝", "3面", "なし", "豊里体育館", "029", None],
    )
    assert record.name == "豊里テニスコート"
    assert record.summary == "コート：人工芝。面数：3面。照明：なし"


GROUND = [None, "施設名", "所在地", "施設の内容", "照明", "利用申込先", "電話番号", "備考"]


def test_a_ground_in_a_park_is_named_after_the_park_and_what_it_is():
    record = one(
        GROUND,
        [
            None,
            "茎崎運動公園",
            "つくば市下岩崎2160-10",
            "野球場 / 多目的広場",
            "あり / なし",
            "茎崎運動公園",
            "029",
            None,
        ],
    )
    assert record.name == "茎崎運動公園 野球場・多目的広場"
    assert record.summary == "野球場・多目的広場。照明：あり・なし"


def test_a_ground_whose_name_already_says_what_it_is_keeps_its_name_and_a_free_one_is_marked_free():
    record = one(
        GROUND,
        [None, "谷田部多目的広場", "つくば市谷田部5210", "多目的広場", "なし", "谷田部総合体育館", "029", "無料"],
    )
    assert record.name == "谷田部多目的広場"
    assert record.is_free is True
    assert record.conditions_text is None


def test_a_ground_row_that_lists_many_things_keeps_its_name_and_a_row_that_says_nothing_is_skipped():
    rows = parse_tsukuba_facilities(
        workbook(
            GROUND,
            [
                None,
                "つくばウェルネスパーク",
                "つくば市山木1562",
                "プール、温浴施設、多目的広場など",
                "あり",
                "同",
                "029",
                None,
            ],
            [None, "大池公園", "つくば市北条1477-1", None, "なし", "筑波総合体育館", "029", None],
        )
    )
    assert [(r.name, r.summary) for r in rows] == [
        ("つくばウェルネスパーク", "プール、温浴施設、多目的広場など。照明：あり")
    ]


def test_a_pool_is_named_after_its_place_and_the_months_it_is_open_are_its_hours():
    record = one(
        [None, "施設名", "所在地", "施設の内容", "期間", "電話番号", "備考"],
        [None, "花畑近隣公園", "つくば市花畑3-11-5", "25メートル・幼児用\n屋外", "7・8月", "029", "期間中のみ"],
    )
    assert (record.name, record.summary, record.hours_text) == (
        "花畑近隣公園 プール",
        "25メートル・幼児用、屋外",
        "期間：7・8月",
    )
    assert record.external_key == "pool:花畑近隣公園"


def test_a_pool_whose_name_already_says_so_keeps_its_name():
    record = one(
        [None, "施設名", "所在地", "施設の内容", "期間", "電話番号", "備考"],
        [None, "みどりのプール", "つくば市みどりの南14-1", "25メートル２槽", "通年", "029", None],
    )
    assert record.name == "みどりのプール"


def test_a_childrens_center_gets_its_full_address_page_and_position():
    record = one(
        ["児童館名", "住所", "電話番号", "ホームページ", "経度（世界測地系）", "緯度（世界測地系）"],
        [
            "栄児童館",
            "横町127-４",
            "029-857-4206",
            "https://www.city.tsukuba.lg.jp/kosodate/1.html",
            "140.143831",
            "36.10506",
        ],
    )
    assert (record.name, record.category_slug) == ("栄児童館", "other")
    assert record.address == "茨城県つくば市横町127-4"
    assert record.official_url == "https://www.city.tsukuba.lg.jp/kosodate/1.html"
    assert (record.latitude, record.longitude) == (36.10506, 140.143831)
    assert record.external_key == "jidokan:栄児童館"


CHILDCARE = ["No", "種別", "名称", "実施日", "実施時間", "住所", "方書", "電話", "経度", "緯度"]


def test_a_childcare_support_base_gets_its_days_and_hours_and_where_inside_another_place_it_is():
    record = one(
        CHILDCARE,
        [
            "2",
            "地域子育て支援拠点",
            "かつらぎクラブ",
            "月曜日～金曜日",
            "9:15～12:00/13:00～15:15",
            "つくば市西大橋４５７−２",
            "かつらぎ保育園内",
            "080",
            "140.0875",
            "36.0724",
        ],
    )
    assert (record.name, record.category_slug) == ("かつらぎクラブ", "other")
    assert record.summary == "地域子育て支援拠点。かつらぎ保育園内"
    assert record.hours_text == "月曜日~金曜日 9:15~12:00/13:00~15:15"
    assert record.address == "茨城県つくば市西大橋457-2"
    assert record.external_key == "childcare:かつらぎクラブ"


def test_a_visiting_playgroup_is_not_a_place_of_its_own_so_it_is_left_out():
    rows = parse_tsukuba_facilities(
        workbook(
            CHILDCARE,
            [
                "12",
                "出張子育て広場",
                "市民ホールやたべ",
                "毎週水曜日",
                "10:00～11:30",
                "つくば市谷田部４７１１",
                None,
                None,
                "140.07",
                "36.03",
            ],
        )
    )
    assert rows == []


def test_an_address_that_is_not_an_address_is_left_empty_so_the_place_waits_for_a_human():
    record = one(
        [None, "施設名", "所在地", "コート", "面数", "照明", "利用申込先", "電話番号", "備考"],
        [None, "小貝川スポーツ公園", "小貝川スポーツ公園", "ハード", "2面", "なし", "小貝川スポーツ公園", "029", None],
    )
    assert record.address is None
    assert record.missing_required() == ["address"]


def test_phone_numbers_are_never_carried_into_a_place():
    record = one(
        [None, "施設名", "所在地", "施設の内容", "利用申込先", "電話番号", "備考"],
        [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ", "大穂交流センター", "029-864-3111", None],
    )
    assert "029-864-3111" not in record.model_dump_json()


def test_a_sheet_it_does_not_know_gives_nothing():
    assert parse_tsukuba_facilities(workbook(["名前", "住所"], ["何か", "どこか"])) == []


def test_the_spreadsheets_are_the_excel_links_of_each_page():
    html = (
        '<a href="//www.city.tsukuba.lg.jp/material/files/group/41/gymnasium.xlsx">体育館 (Excelファイル)</a>'
        '<a href="/material/files/group/41/map.pdf">地図</a>'
        '<a href="/material/files/group/41/tenniscourt.xlsx">テニスコート</a>'
    )
    assert spreadsheet_urls(html) == [
        "https://www.city.tsukuba.lg.jp/material/files/group/41/gymnasium.xlsx",
        "https://www.city.tsukuba.lg.jp/material/files/group/41/tenniscourt.xlsx",
    ]


class FakeFetcher:
    def __init__(self, pages: dict[str, str | bytes]) -> None:
        self.pages = pages

    def get(self, url: str) -> FetchResult:
        body = self.pages[url]
        return FetchResult(
            url=url, status=200, content_type="text/html", body=body if isinstance(body, bytes) else body.encode()
        )


def test_fetching_returns_every_spreadsheet_linked_from_the_three_pages_and_none_of_the_pages():
    pages: dict[str, str | bytes] = {page: f'<a href="/files/{i}.xlsx">一覧</a>' for i, page in enumerate(PAGES)}
    pages.update({f"https://www.city.tsukuba.lg.jp/files/{i}.xlsx": f"sheet-{i}".encode() for i in range(len(PAGES))})
    documents = TSUKUBA_FACILITIES.fetch(FakeFetcher(pages))
    assert [d.body for d in documents] == [b"sheet-0", b"sheet-1", b"sheet-2"]


def test_a_page_without_any_spreadsheet_is_an_error_so_a_change_of_the_site_shows_up_as_a_failed_run():
    pages: dict[str, str | bytes] = {page: "<p>作りが変わった</p>" for page in PAGES}
    with pytest.raises(LookupError):
        TSUKUBA_FACILITIES.fetch(FakeFetcher(pages))


def test_the_source_is_registered_as_open_data_under_cc_by():
    spec = TSUKUBA_FACILITIES.spec
    assert (spec.slug, spec.license, spec.open_data, spec.fetch_method) == (
        "tsukuba-facilities",
        "CC BY 4.0",
        True,
        "xlsx",
    )
