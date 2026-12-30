import io
import json
from datetime import date

import openpyxl
import pytest

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.sports_hours import sports_hours
from tsukuba_pipeline.adapters.tsukuba_facilities import (
    PAGES,
    TSUKUBA_FACILITIES,
    jidokan_document,
    parse_jidokan,
    parse_tsukuba_facilities,
    spreadsheet_urls,
)
from tsukuba_pipeline.dedupe import place_duplicate
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

GYM = [None, "施設名", "所在地", "施設の内容", "利用申込先", "電話番号", "備考"]
TENNIS = [None, "施設名", "所在地", "コート", "面数", "照明", "利用申込先", "電話番号", "備考"]
GROUND = [None, "施設名", "所在地", "施設の内容", "照明", "利用申込先", "電話番号", "備考"]
POOL = [None, "施設名", "所在地", "施設の内容", "期間", "電話番号", "備考"]
JIDOKAN = ["児童館名", "住所", "電話番号", "ホームページ", "経度（世界測地系）", "緯度（世界測地系）"]
CHILDCARE = ["No", "種別", "名称", "実施日", "実施時間", "住所", "方書", "電話", "経度", "緯度"]


def workbook(*rows) -> bytes:
    book = openpyxl.Workbook()
    for row in rows:
        book.active.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def one(key: str, *rows):
    [record] = parse_tsukuba_facilities(workbook(*rows), key)
    return record


def test_a_gymnasium_keeps_its_name_and_gets_what_it_has_and_where_to_apply():
    record = one(
        "gymnasium",
        GYM,
        [None, "洞峰公園体育館", "つくば市二の宮2-20", "アリーナ\n柔剣道場", "洞峰公園", "029-852-1432", None],
    )
    assert (record.kind, record.category_slug, record.city_slug) == ("facility", "sports", "tsukuba")
    assert (record.name, record.address) == ("洞峰公園体育館", "茨城県つくば市二の宮2-20")
    assert record.summary == "アリーナ、柔剣道場"
    assert record.reservation_text == "申込先：洞峰公園"
    assert record.external_key == "gymnasium:洞峰公園体育館"


def test_a_remark_is_added_to_the_description_since_it_is_not_a_condition_of_use():
    record = one("gymnasium", GYM, [None, "洞峰公園体育館", "つくば市二の宮2-20", "アリーナ", "洞峰公園", None, "県営"])
    assert record.summary == "アリーナ。県営"
    assert record.conditions_text is None


def test_a_remark_about_booking_is_shown_with_where_to_apply():
    row = [
        None,
        "豊里ゆかりの森テニスコート",
        "つくば市遠東676",
        "ハード",
        "2面",
        "なし",
        "昆虫館",
        None,
        "ネット予約は不可",
    ]
    record = one("tennis", TENNIS, row)
    assert record.reservation_text == "申込先：昆虫館。ネット予約は不可"
    assert record.summary == "コート：ハード。面数：2面。照明：なし"


def test_a_remark_that_says_free_marks_the_place_free_and_the_rest_of_it_is_kept():
    free = one(
        "ground", GROUND, [None, "谷田部多目的広場", "つくば市谷田部5210", "多目的広場", "なし", "体育館", None, "無料"]
    )
    assert (free.is_free, free.summary) == (True, "多目的広場。照明：なし")
    both = one(
        "ground",
        GROUND,
        [None, "谷田部多目的広場", "つくば市谷田部5210", "多目的広場", "なし", "体育館", None, "無料\n要予約"],
    )
    assert (both.is_free, both.reservation_text) == (True, "申込先：体育館。要予約")


def test_a_tennis_court_in_a_park_is_named_after_the_park_and_the_court_so_it_is_not_taken_for_the_park_itself():
    row = [
        None,
        "さくら運動公園",
        "つくば市金田1603",
        "ハード、クレー",
        "ハード２面\nクレー３面",
        "ハード：あり\nクレー：なし",
        "さくら運動公園",
        None,
        None,
    ]
    record = one("tennis", TENNIS, row)
    assert record.name == "さくら運動公園 テニスコート"
    assert record.summary == "コート：ハード、クレー。面数：ハード2面、クレー3面。照明：ハード：あり、クレー：なし"
    assert record.external_key == "tennis:さくら運動公園"


def test_a_tennis_court_whose_name_already_says_so_keeps_its_name():
    record = one(
        "tennis",
        TENNIS,
        [None, "豊里テニスコート", "つくば市高野1197-20", "人工芝", "3面", "なし", "豊里体育館", None, None],
    )
    assert record.name == "豊里テニスコート"


def test_a_ground_in_a_park_is_named_after_the_park_and_what_it_is():
    row = [
        None,
        "茎崎運動公園",
        "つくば市下岩崎2160-10",
        "野球場 / 多目的広場",
        "あり / なし",
        "茎崎運動公園",
        None,
        None,
    ]
    record = one("ground", GROUND, row)
    assert record.name == "茎崎運動公園 野球場・多目的広場"
    assert record.summary == "野球場・多目的広場。照明：あり・なし"


def test_a_ground_whose_name_already_says_what_it_is_keeps_its_name():
    record = one(
        "ground", GROUND, [None, "吉沼野球場", "つくば市西高野821", "野球場", "なし", "吉沼体育館", None, None]
    )
    assert record.name == "吉沼野球場"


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
                None,
                None,
            ],
            [None, "テスト公園", "つくば市北条1477-1", None, "なし", "筑波総合体育館", None, None],
        ),
        "ground",
    )
    assert [(r.name, r.summary) for r in rows] == [
        ("つくばウェルネスパーク", "プール、温浴施設、多目的広場など。照明：あり")
    ]


@pytest.mark.parametrize(("listed", "name"), [(None, "大池公園 野球場"), ("多目的広場", "大池公園 多目的広場")])
def test_the_ground_of_oike_park_is_called_a_ball_field_as_on_its_page_until_the_spreadsheet_says_what_it_is(
    listed, name
):
    row = [None, "大池公園", "つくば市北条1477-1", listed, "なし", "筑波総合体育館", None, None]
    record = one("ground", GROUND, row)
    assert (record.name, record.external_key) == (name, "ground:大池公園")
    assert record.summary == f"{name.removeprefix('大池公園 ')}。照明：なし"


def test_a_desk_written_as_the_same_is_the_place_itself_so_the_page_never_says_to_apply_to_the_same():
    row = [None, "小貝川スポーツ公園", "小貝川スポーツ公園", "ハード", "2面", "なし", "同", None, None]
    assert one("tennis", TENNIS, row).reservation_text == "申込先：小貝川スポーツ公園"


def test_a_pool_is_named_after_its_place_and_the_months_it_is_open_are_shown_as_its_hours():
    record = one(
        "pool",
        POOL,
        [None, "花畑近隣公園", "つくば市花畑3-11-5", "25メートル・幼児用\n屋外", "7・8月", None, "期間中のみ"],
    )
    assert (record.name, record.hours_text) == ("花畑近隣公園 プール", "7・8月")
    assert record.summary == "25メートル・幼児用、屋外。期間中のみ"
    assert record.external_key == "pool:花畑近隣公園"


def test_a_pool_whose_name_already_says_so_keeps_its_name():
    record = one("pool", POOL, [None, "みどりのプール", "つくば市みどりの南14-1", "25メートル２槽", "通年", None, None])
    assert record.name == "みどりのプール"


def test_a_childrens_center_gets_its_full_address_page_and_position():
    row = [
        "栄児童館",
        "横町127-４",
        "029-857-4206",
        "https://www.city.tsukuba.lg.jp/kosodate/1.html",
        "140.143831",
        "36.10506",
    ]
    record = one("jidokan", JIDOKAN, row)
    assert (record.name, record.category_slug) == ("栄児童館", "childcare")
    assert record.address == "茨城県つくば市横町127-4"
    assert record.official_url == "https://www.city.tsukuba.lg.jp/kosodate/1.html"
    assert (record.latitude, record.longitude) == (36.10506, 140.143831)
    assert record.external_key == "jidokan:栄児童館"


def test_a_childrens_center_address_that_already_names_the_city_is_not_given_the_city_twice():
    record = one("jidokan", JIDOKAN, ["栄児童館", "つくば市横町127-4", None, None, "140.14", "36.10"])
    assert record.address == "茨城県つくば市横町127-4"


def test_a_missing_or_impossible_position_is_dropped_and_the_place_is_still_taken_in():
    blank = one("jidokan", JIDOKAN, ["栄児童館", "横町127-4", None, None, "140.14", None])
    swapped = one("jidokan", JIDOKAN, ["栄児童館", "横町127-4", None, None, "36.10", "140.14"])
    for record in (blank, swapped):
        assert (record.name, record.latitude, record.longitude) == ("栄児童館", None, None)


JIDOKAN_PAGE = """
<h3><span>利用可能時間</span></h3>
<div class="wysiwyg">
  <p>〇東児童館・大曽根児童館・茎崎児童センター</p>
  <ul><li>月曜日から金曜日：午前8時30分から午後6時</li></ul>
  <p>【注意】市内小学校等の学校休業日（臨時休業日を除く。）は、午前8時00分から開館しています。</p>
  <ul><li>土曜日・日曜日：午前9時から午後5時</li></ul>
  <p>&nbsp;</p>
  <p>〇上記以外の児童館</p>
  <ul><li>月曜日から金曜日：午前8時30分から午後6時</li></ul>
  <p>【注意】市内小学校等の学校休業日（臨時休業日を除く。）は、午前8時00分から開館しています。</p>
  <ul><li>第2土曜日：午前8時30分から正午</li></ul>
</div>
<h3><span>休館日</span></h3>
<div class="wysiwyg">
  <p>〇東児童館・大曽根児童館・茎崎児童センター</p>
  <ul><li>祝日・年末年始等</li></ul>
  <p>〇上記以外の児童館</p>
  <ul><li>土曜日（第2土曜日を除く）</li><li>日曜日・祝日・年末年始等</li></ul>
  <p>詳細は各児童館にお問い合わせください。</p>
</div>
"""
JIDOKAN_ROWS = [
    [name, "東2-24-1", None, None, "140.14", "36.10"]
    for name in ("東児童館", "大曽根児童館（なかよし館）", "茎崎児童センター", "栄児童館")
]


def jidokan(page: str = JIDOKAN_PAGE, rows=JIDOKAN_ROWS):
    return {r.name: r for r in parse_jidokan(jidokan_document(page, workbook(JIDOKAN, *rows)))}


def test_the_three_childrens_centers_open_on_weekends_are_told_apart_from_the_others_which_open_one_saturday_a_month():
    centers = jidokan()
    weekend = "月曜日〜金曜日 8:30〜18:00（学校休業日は8:00から。臨時休業日を除く）、土曜日・日曜日 9:00〜17:00"
    for name in ("東児童館", "大曽根児童館(なかよし館)", "茎崎児童センター"):
        assert (centers[name].hours_text, centers[name].closed_days_text) == (
            weekend,
            "祝日・年末年始（12月29日〜1月3日）。ほかの休みは各館に確認",
        )
    assert (
        centers["栄児童館"].hours_text
        == "月曜日〜金曜日 8:30〜18:00（学校休業日は8:00から。臨時休業日を除く）、第2土曜日 8:30〜12:00"
    )
    assert (
        centers["栄児童館"].closed_days_text
        == "土曜日（第2土曜日を除く）、日曜日・祝日・年末年始（12月29日〜1月3日）。ほかの休みは各館に確認"
    )


def test_the_dates_of_the_new_year_come_from_a_notice_of_the_city_since_the_page_of_the_centers_has_none():
    for center in jidokan().values():
        assert "12月29日（火曜日）から1月3日（日曜日）まで休み" in center.evidence["closed_days_text"]
        assert "https://www.city.tsukuba.lg.jp/" in center.evidence["closed_days_text"]


def test_a_childrens_center_keeps_its_key_and_position_when_its_hours_are_added():
    record = jidokan()["栄児童館"]
    assert (record.external_key, record.latitude, record.category_slug) == ("jidokan:栄児童館", 36.10, "childcare")


@pytest.mark.parametrize(
    ("before", "after"),
    [
        ("利用可能時間", "ご案内"),
        ("<h3><span>休館日</span></h3>", ""),
        ("午前9時から午後5時", "お問い合わせください"),
        ("〇上記以外の児童館", "〇そのほか"),
        ("東児童館・大曽根児童館", "北児童館・大曽根児童館"),
        ("は、午前8時00分から開館しています。", "は休館です。"),
        ("は、午前8時00分から開館しています。", "は、午前8時00分から開館し、午後5時に閉館します。"),
        ("〇東児童館", "◆東児童館"),
        ("午前9時から午後5時", "午前9時から午後13時"),
        ("<li>祝日・年末年始等</li>", "<li>祝日・年末年始等</li><li>【注意】12月28日は臨時開館します</li>"),
        ("<li>祝日・年末年始等</li>", "<li>祝日・年末年始等</li><li>お問い合わせは各児童館へ</li>"),
        ("<li>祝日・年末年始等</li>", "<li>年末年始等・祝日</li>"),
        ("<li>祝日・年末年始等</li>", "<li>祝日</li>"),
        (
            "<li>月曜日から金曜日：午前8時30分から午後6時</li>",
            "<li>土曜日・日曜日：午前9時から午後5時</li><li>月曜日から金曜日：午前8時30分から午後6時</li>"
            "<li>土曜日・日曜日：午前9時から午後5時</li>",
        ),
    ],
)
def test_hours_the_page_no_longer_writes_in_the_known_way_are_an_error_so_wrong_hours_are_never_shown(before, after):
    with pytest.raises(ValueError):
        jidokan(JIDOKAN_PAGE.replace(before, after))


def test_a_center_written_twice_is_an_error_so_summer_hours_never_replace_the_usual_ones():
    document = json.loads(jidokan_document(JIDOKAN_PAGE, workbook(JIDOKAN, *JIDOKAN_ROWS)))
    document["hours"] = document["hours"] + document["hours"]
    with pytest.raises(ValueError):
        parse_jidokan(json.dumps(document).encode())


def test_a_line_after_the_closing_note_is_an_error_so_an_added_closure_is_not_dropped_silently():
    document = json.loads(jidokan_document(JIDOKAN_PAGE, workbook(JIDOKAN, *JIDOKAN_ROWS)))
    note = "詳細は各児童館にお問い合わせください。"
    lines = [line for line in document["closed"] if line != note]
    parse_jidokan(json.dumps({**document, "closed": [*lines, note]}).encode())
    with pytest.raises(ValueError):
        parse_jidokan(json.dumps({**document, "closed": [*lines, note, "【注意】12月28日は臨時休館"]}).encode())


def test_markup_nested_inside_a_list_item_does_not_show_the_same_hours_twice():
    nested = JIDOKAN_PAGE.replace("<li>", "<li><p>").replace("</li>", "</p></li>")
    assert jidokan(nested) == jidokan()


def test_noon_and_midnight_hours_are_read_on_the_24_hour_clock():
    page = JIDOKAN_PAGE.replace("から正午", "から午後12時30分")
    assert jidokan(page)["栄児童館"].hours_text.endswith("第2土曜日 8:30〜12:30")


def test_only_the_hours_and_the_spreadsheet_decide_whether_the_childrens_centers_are_read_again():
    body = workbook(JIDOKAN, *JIDOKAN_ROWS)
    first = jidokan_document("<p>お知らせ1</p>" + JIDOKAN_PAGE, body)
    assert first == jidokan_document("<p>お知らせ2</p>" + JIDOKAN_PAGE, body)
    assert first != jidokan_document(JIDOKAN_PAGE.replace("午後5時", "午後4時"), body)


def test_a_childcare_support_base_gets_its_days_and_hours_and_where_inside_another_place_it_is():
    row = [
        "2",
        "地域子育て支援拠点",
        "かつらぎクラブ",
        "月曜日～金曜日",
        "9:15～12:00/13:00～15:15",
        "つくば市西大橋４５７−２",
        "かつらぎ保育園内",
        None,
        "140.0875",
        "36.0724",
    ]
    record = one("childcare", CHILDCARE, row)
    assert (record.name, record.category_slug) == ("かつらぎクラブ", "childcare")
    assert record.summary == "地域子育て支援拠点。かつらぎ保育園内"
    assert record.hours_text == "月曜日〜金曜日 9:15〜12:00/13:00〜15:15"
    assert record.address == "茨城県つくば市西大橋457-2"
    assert record.external_key == "childcare:かつらぎクラブ"
    assert record.conditions_text == "つくば市に住む0歳〜就学前の子と保護者、妊娠中の人"
    assert "https://www.city.tsukuba.lg.jp/kosodate/kosodate/shien/1001133.html" in record.evidence["conditions_text"]


def test_only_the_first_line_of_the_days_and_hours_is_used_so_long_notes_do_not_crowd_the_hours():
    row = [
        "1",
        "地域子育て支援拠点",
        "子育て総合支援センター",
        "月～日曜日\n（注意）日曜日は一部のみ",
        "8:30～17:00 \n（つどいの場は9:00～16:00）",
        "つくば市流星台６１－１",
        None,
        None,
        "140.12",
        "36.09",
    ]
    assert one("childcare", CHILDCARE, row).hours_text == "月〜日曜日 8:30〜17:00"


def test_a_visiting_playgroup_is_not_a_place_of_its_own_so_it_is_left_out():
    row = [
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
    ]
    assert parse_tsukuba_facilities(workbook(CHILDCARE, row), "childcare") == []


def test_an_address_that_is_not_an_address_is_left_empty_so_the_place_waits_for_a_human():
    record = one(
        "tennis", TENNIS, [None, "小貝川スポーツ公園", "小貝川スポーツ公園", "ハード", "2面", "なし", "同", None, None]
    )
    assert record.address is None
    assert record.missing_required() == ["address"]


def test_phone_numbers_are_never_carried_into_a_place():
    record = one(
        "gymnasium",
        GYM,
        [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ", "大穂交流センター", "029-864-3111", None],
    )
    assert "029-864-3111" not in record.model_dump_json()


def test_an_added_column_does_not_change_which_kind_of_place_a_sheet_holds():
    with_lighting = [None, "施設名", "所在地", "施設の内容", "照明", "期間", "利用申込先", "電話番号", "備考"]
    record = one(
        "gymnasium",
        with_lighting,
        [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ", "あり", "通年", "大穂交流センター", None, None],
    )
    assert (record.name, record.external_key) == ("大穂体育館", "gymnasium:大穂体育館")


def test_a_sheet_that_lost_a_column_it_needs_is_an_error_tried_again_each_run_so_no_place_goes_stale():
    with pytest.raises(LookupError) as no_name:
        parse_tsukuba_facilities(
            workbook([None, "名称", "所在地", "施設の内容"], [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ"]),
            "gymnasium",
        )
    with pytest.raises(LookupError) as no_address:
        parse_tsukuba_facilities(
            workbook([None, "施設名", "施設の内容"], [None, "大穂体育館", "アリーナ"]), "gymnasium"
        )
    for raised in (no_name, no_address):
        assert not isinstance(raised.value, PermanentExtractError)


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
        self.seen: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.seen.append(url)
        body = self.pages[url]
        return FetchResult(
            url=url, status=200, content_type="text/html", body=body if isinstance(body, bytes) else body.encode()
        )


FILES = {
    PAGES[0]: ["gymnasium.xlsx", "tenniscourt.xlsx", "ground.xlsx", "swimmingpoolnew.xlsx", "other2027.xlsx"],
    PAGES[1]: ["jidokan20260401.xlsx"],
    PAGES[2]: ["chiikikosodateshiennkyotennR80601.xlsx"],
}


def site(files: dict[str, list[str]]) -> dict[str, str | bytes]:
    pages: dict[str, str | bytes] = {}
    for page, names in files.items():
        pages[page] = "".join(f'<a href="/files/{name}">表</a>' for name in names)
        pages.update({f"https://www.city.tsukuba.lg.jp/files/{name}": name.encode() for name in names})
    return pages


def test_fetching_returns_the_six_known_spreadsheets_and_neither_the_pages_nor_a_spreadsheet_it_does_not_know():
    fetcher = FakeFetcher(site(FILES))
    documents = TSUKUBA_FACILITIES.fetch(fetcher)
    [centers] = [d for d in documents if "jidokan" in d.url]
    assert centers.content_type == "application/json" and json.loads(centers.body)
    assert [d.url.rsplit("/", 1)[1] for d in documents] == [
        "gymnasium.xlsx",
        "tenniscourt.xlsx",
        "ground.xlsx",
        "swimmingpoolnew.xlsx",
        "jidokan20260401.xlsx",
        "chiikikosodateshiennkyotennR80601.xlsx",
    ]
    assert "https://www.city.tsukuba.lg.jp/files/other2027.xlsx" not in fetcher.seen


def test_a_known_spreadsheet_missing_from_its_page_is_an_error_so_a_change_of_the_site_shows_up_as_a_failed_run():
    files = {**FILES, PAGES[1]: []}
    with pytest.raises(LookupError):
        TSUKUBA_FACILITIES.fetch(FakeFetcher(site(files)))


def test_each_document_is_read_as_the_kind_its_file_name_says_and_an_unknown_file_is_an_error():
    keys = [key for key in sports_hours("tsukuba") if key.startswith("gymnasium:")]
    body = workbook(GYM, *([None, key.removeprefix("gymnasium:"), "つくば市1-1"] for key in keys))
    context = ExtractContext(today=date(2026, 12, 22))
    known = FetchResult(
        url="https://www.city.tsukuba.lg.jp/material/files/group/41/gymnasium.xlsx",
        status=200,
        content_type="x",
        body=body,
    )
    assert [r.external_key for r in TSUKUBA_FACILITIES.extract(known, context)] == keys
    unknown = FetchResult(
        url="https://www.city.tsukuba.lg.jp/files/other.xlsx", status=200, content_type="x", body=body
    )
    with pytest.raises(PermanentExtractError):
        TSUKUBA_FACILITIES.extract(unknown, context)


def checked_places(key: str, header: list, row: list) -> dict[str, PlaceRecord]:
    names = [k.removeprefix(f"{key}:") for k in sports_hours("tsukuba", f"{key}:")]
    rows = [row if name == row[1] else [None, name, "つくば市1-1", "x", "x", "x", "x"] for name in names]
    url = {"tennis": "tenniscourt", "ground": "ground"}[key]
    document = FetchResult(url=f"https://x/{url}.xlsx", status=200, content_type="x", body=workbook(header, *rows))
    return {r.external_key: r for r in TSUKUBA_FACILITIES.extract(document, ExtractContext(today=date(2026, 12, 30)))}


def test_the_courts_of_kokaigawa_sports_park_have_all_that_is_needed_to_be_shown_with_a_map():
    row = [None, "小貝川スポーツ公園", "小貝川スポーツ公園", "ハード", "2面", "なし", "同", None, None]
    courts = checked_places("tennis", TENNIS, row)["tennis:小貝川スポーツ公園"]
    assert (courts.name, courts.address) == ("小貝川スポーツ公園 テニスコート", "茨城県つくば市高良田455-1")
    assert courts.missing_required() == []
    assert (courts.latitude, courts.longitude) == (36.06149, 140.01478)
    assert courts.hours_text == "9:00〜17:00（5〜8月は19:00まで）"
    assert courts.closed_days_text == "年末年始（12月28日〜1月4日）"
    assert courts.fee_text == "1面2時間530円"
    assert courts.reservation_text.startswith("申込先：小貝川スポーツ公園。28日前から窓口")


def test_the_ball_field_of_oike_park_has_all_that_is_needed_to_be_shown_with_a_map():
    row = [None, "大池公園", "つくば市北条1477-1", None, "なし", "筑波総合体育館", None, None]
    field = checked_places("ground", GROUND, row)["ground:大池公園"]
    assert (field.name, field.address) == ("大池公園 野球場", "茨城県つくば市北条1477-1")
    assert field.missing_required() == []
    assert (field.latitude, field.longitude) == (36.17401, 140.10452)
    assert field.hours_text == "8:30〜17:00"
    assert field.closed_days_text == "年末年始（12月28日〜1月4日）"
    assert field.fee_text == "2時間30分1,060円"
    assert field.reservation_text.startswith("申込先：筑波総合体育館。28日前から窓口")


@pytest.mark.parametrize(
    ("name", "address", "others"),
    [
        ("大池公園 野球場", "茨城県つくば市北条1477-1", ["大池公園", "大池公園 テニスコート", "筑波総合体育館"]),
        (
            "小貝川スポーツ公園 テニスコート",
            "茨城県つくば市高良田455-1",
            ["小貝川スポーツ公園", "小貝川スポーツ公園 野球場"],
        ),
    ],
)
def test_the_two_places_are_not_taken_for_the_park_or_the_other_places_in_it(name, address, others):
    assert [o for o in others if place_duplicate(name, o, 0.0, (address, address))] == []


def test_the_source_is_registered_as_open_data_under_cc_by():
    spec = TSUKUBA_FACILITIES.spec
    assert (spec.slug, spec.license, spec.open_data, spec.fetch_method) == (
        "tsukuba-facilities",
        "CC BY 4.0",
        True,
        "xlsx",
    )


def test_a_childrens_center_that_shuts_for_a_weekend_says_so_first_and_keeps_the_hours_and_days_its_page_gives():
    url = "https://www.city.tsukuba.lg.jp/material/files/group/65/jidokan.xlsx"
    linked = "吾妻西児童館"
    rows = [*JIDOKAN_ROWS, [linked, "吾妻2-16", None, "https://www.city.tsukuba.lg.jp/jidoukan/adumanishi/index.html"]]
    body = jidokan_document(JIDOKAN_PAGE, workbook(JIDOKAN, *rows))
    document = FetchResult(url=url, status=200, content_type="application/json", body=body)
    context = ExtractContext(today=date(2026, 12, 30))
    before, after = jidokan(rows=rows), {r.name: r for r in TSUKUBA_FACILITIES.extract(document, context)}
    name = "大曽根児童館(なかよし館)"
    waxing = "2027年1月30日〜2027年1月31日はワックス清掃のため休館。"
    assert after[name].closed_days_text == waxing + before[name].closed_days_text
    assert after[name].hours_text == before[name].hours_text
    assert after[linked].official_url == "https://www.city.tsukuba.lg.jp/jidoukan/azumanishi/index.html"
    assert after[linked].closed_days_text == before[linked].closed_days_text
    checked = {name, linked}
    assert {k: r for k, r in after.items() if k not in checked} == {k: r for k, r in before.items() if k not in checked}
