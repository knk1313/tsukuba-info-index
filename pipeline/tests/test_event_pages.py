import json
from dataclasses import replace
from datetime import date, time

import httpx
import pytest

from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.adapters.event_pages import PAGE_READ, PAGE_UNREAD, page_facts, read_pages
from tsukuba_pipeline.adapters.events import MORIYA_EVENTS, TSUKUBA_CALENDAR
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.reconcile import HOURS_UNREAD, compare, snapshot

TODAY = date(2026, 12, 23)
SITE = "https://www.city.moriya.ibaraki.jp/"


def moriya_page(details: str, categories: str = "<span>子ども・子育て</span>") -> bytes:
    return f"""<html><body><main><h1>催し</h1><p class="ecategory">イベントカテゴリ：
{categories}
</p><dl><dt>開催日</dt><dd><p>令和9年1月30日</p></dd>{details}</dl></main></body></html>""".encode()


def definition(label: str, value: str) -> str:
    return f"<dt>{label}</dt>\n<dd>\n<p>{value}</p>\n</dd>"


def test_reads_who_an_event_is_for_and_what_it_costs_word_for_word_from_the_labelled_parts_of_the_page():
    facts = page_facts(
        moriya_page(definition("対象", "市内在住の年中・年長児") + definition("参加費", "親子2人1組<b>600円</b>"))
    )
    assert facts == {"audience": "市内在住の年中・年長児", "fee": "親子2人1組600円", "categories": ["子ども・子育て"]}


def test_reads_the_same_facts_from_the_headings_tsukuba_uses():
    html = """<h3><span><span>対象</span></span></h3><div><ul><li>小学3年生以上</li><li>募集人数50名</li></ul></div>
    <h3><span>参加費</span></h3><div><p>無料（傷害保険は主催者側で加入）</p></div><h3>申込方法</h3><div>フォーム</div>"""
    assert page_facts(html.encode()) == {
        "audience": "小学3年生以上 募集人数50名",
        "fee": "無料（傷害保険は主催者側で加入）",
        "categories": [],
    }


def test_keeps_nothing_else_from_the_page_so_contact_names_and_phone_numbers_are_never_stored():
    facts = page_facts(moriya_page(definition("問い合わせ", "守谷 電話：090-0000-0000") + definition("費用", "無料")))
    assert "090" not in json.dumps(facts, ensure_ascii=False)


def test_a_label_that_appears_twice_with_different_values_is_left_out_because_it_may_belong_to_another_event():
    twice = moriya_page(definition("参加費", "無料") + definition("参加費", "500円"))
    assert page_facts(twice)["fee"] is None
    same = moriya_page(definition("参加費", "無料") + definition("参加費", "無料"))
    assert page_facts(same)["fee"] == "無料"


def test_a_long_condition_is_shortened_to_its_first_line_and_says_there_is_more():
    rest = "守谷市に住民票があり、初めての子育てを迎えられるご夫婦。" * 4
    assert page_facts(moriya_page(definition("対象", f"妊娠中<br>{rest}")))["audience"] == "妊娠中（ほかにも条件あり）"


@pytest.mark.parametrize("first", ["次の（1）～（5）のすべてに該当するかた", "以下のすべてに当てはまる方", "あ" * 61])
def test_a_long_condition_whose_first_line_says_nothing_by_itself_is_left_out(first):
    assert page_facts(moriya_page(definition("対象", f"{first}<br>{'条件' * 50}")))["audience"] is None


def test_a_long_fee_is_left_out_rather_than_cut_because_a_partial_price_would_mislead():
    assert page_facts(moriya_page(definition("費用", "一般1,000円 " * 20)))["fee"] is None


def test_hidden_comments_scripts_and_styles_are_neither_values_nor_part_of_a_label():
    page = """<dl><dt><!-- x -->参加費</dt><dd><!-- 500円 --><script>var a = "600円"</script>
    <style>.a{}</style><p>無料</p></dd></dl>"""
    assert page_facts(page.encode())["fee"] == "無料"


@pytest.mark.parametrize(
    "rest",
    [
        "<h5>問い合わせ</h5><p>守谷 090-0000-0000</p>",
        "<div><h5>問い合わせ</h5><p>守谷 090-0000-0000</p></div>",
        "<div><p></p><h6>問い合わせ</h6></div><p>守谷 090-0000-0000</p>",
    ],
)
def test_a_value_ends_at_the_next_heading_of_any_level_even_inside_a_wrapper(rest):
    assert page_facts(f"<h4>対象</h4><p>小学生</p>{rest}".encode())["audience"] == "小学生"


@pytest.mark.parametrize(
    "page",
    [
        "<h3>費用</h3><div>無料</div><h4>材料費</h4><div>500円</div>",
        "<dl><dt>費用</dt><dd><p>無料</p><h4>材料費</h4><p>500円</p></dd></dl>",
    ],
)
def test_a_fee_split_by_smaller_headings_is_left_out_because_only_part_of_the_price_would_be_shown(page):
    assert page_facts(page.encode())["fee"] is None


def test_a_charge_under_its_own_label_is_shown_with_the_fee_and_makes_the_event_paid():
    [record] = moriya_records(moriya_site(moriya_page(definition("参加費", "無料") + definition("材料費", "500円"))))
    assert (record.fee_text, record.is_free) == ("無料 材料費：500円", False)


def moriya_js(*events: dict) -> bytes:
    return ("var event_data = {\nevents: " + json.dumps(list(events), ensure_ascii=False) + "\n};").encode()


def moriya_event(number: int, title: str = "親子クッキング", day: str = "2099/01/30") -> dict:
    return {"eventtitle": title, "url": f"/kosodate/{number}.html", "opendays": [day], "times": [], "place2": ""}


class Site:
    def __init__(self, pages: dict[str, bytes | Exception]) -> None:
        self.pages = pages
        self.requested: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.requested.append(url)
        page = self.pages[url]
        if isinstance(page, Exception):
            raise page
        return FetchResult(url=url, status=200, content_type="text/html", body=page)


def moriya_records(site: Site):
    [document] = MORIYA_EVENTS.fetch(site)
    return MORIYA_EVENTS.extract(document, ExtractContext(today=TODAY))


def moriya_site(page: bytes | Exception, title: str = "親子クッキング") -> Site:
    return Site({SITE + "event.js": moriya_js(moriya_event(1, title)), SITE + "kosodate/1.html": page})


@pytest.mark.parametrize(
    ("fee", "is_free"),
    [
        ("無料", True),
        ("無料（傷害保険は主催者側で加入）", True),
        ("親子2人1組600円", False),
        ("一般：1,000円 未就学児：無料", False),
        ("無料（材料費500円）", False),
        ("０円", True),
        ("実費", None),
        ("参加無料", True),
        ("入場料は無料", True),
        ("無料（材料費は実費）", None),
        ("無料（一部有料）", None),
        ("未就学児のみ無料", None),
        ("無料（材料費 500 円）", False),
        ("大人 500 円", False),
        ("1万円", False),
        ("5千円", False),
        ("¥500", False),
        ("無料（中学生以下）", None),
        ("無料（入館料が必要）", None),
        ("無料 ※教材費は各自負担", None),
        ("無料（申込不要）", True),
        ("無料（要事前申込）", True),
        ("無料（申し込み不要）", True),
        ("無料（事前予約・当日申し込み両方可能）", True),
        ("無料（事前申込）", None),
        ("無料（要予約、材料費は実費）", None),
    ],
)
def test_an_event_is_free_only_when_the_fee_says_so_and_names_no_amount_or_other_charge(fee, is_free):
    [record] = moriya_records(moriya_site(moriya_page(definition("参加費", fee))))
    assert (record.fee_text, record.is_free) == (fee, is_free)


def test_the_page_adds_the_audience_and_the_citys_own_childrens_category_to_the_calendar_facts():
    [record] = moriya_records(moriya_site(moriya_page(definition("対象", "5歳以上")), title="尺八クラブ"))
    assert (record.name, record.audiences, record.category_slug) == ("尺八クラブ", ["5歳以上"], "kids")
    assert record.evidence["audiences"] == "5歳以上"
    assert record.flags == [PAGE_READ]


def moriya_place(details: str, place: str = ""):
    event = moriya_event(1) | {"place2": place}
    site = Site({SITE + "event.js": moriya_js(event), SITE + "kosodate/1.html": moriya_page(details)})
    [record] = moriya_records(site)
    return record


def test_moriya_takes_the_venue_from_its_own_label_on_the_page_when_the_calendar_leaves_it_empty():
    record = moriya_place(definition("開催場所", '<a href="/a.html">もりりん高野（高野公民館）</a>'))
    assert (record.venue_name, record.city_slug) == ("もりりん高野（高野公民館）", "moriya")
    assert record.evidence["venue_name"] == "もりりん高野（高野公民館）"


def test_moriya_keeps_the_venue_of_the_calendar_even_when_the_page_words_it_another_way():
    record = moriya_place(definition("開催場所", "もりりん中央（中央公民館）"), place="もりりん中央 2階 集会室")
    assert record.venue_name == "もりりん中央 2階 集会室"
    assert "venue_name" not in record.evidence


@pytest.mark.parametrize(
    "details",
    [
        "",
        definition("問い合わせ", "もりりん中央"),
        definition("受取場所", "中央図書館 2階 サービスカウンター"),
        definition("開催場所", "もりりん中央") + definition("開催場所", "もりりん高野"),
        definition("開催場所", "もりりん中央<br>もりりん高野"),
        definition("開催場所", "下記のとおり"),
        definition("開催場所", "チラシをご覧ください"),
        definition("開催場所", "未定"),
        definition("開催場所", "あ" * 61),
        "<dt>開催場所</dt><dd><p>もりりん中央</p><h4>2日目</h4><p>もりりん高野</p></dd>",
    ],
)
def test_moriya_leaves_the_venue_empty_when_the_page_names_none_or_does_not_name_exactly_one(details):
    record = moriya_place(details)
    assert (record.venue_name, record.city_slug) == (None, "moriya")
    assert "venue_name" not in record.evidence


def test_moriya_an_event_whose_page_names_a_hall_in_the_next_city_belongs_to_that_city():
    assert moriya_place(definition("開催場所", "取手市民会館 大ホール")).city_slug == "toride"
    outside = moriya_place(definition("開催場所", "水戸市民会館"))
    assert (outside.city_slug, outside.flags) == ("moriya", ["outside_covered_cities:水戸市", PAGE_READ])


def tsukuba_place(page: str):
    url = "https://www.city.tsukuba.lg.jp/a/1.html"
    item = {"page_no": 1, "page_name": "料理講座", "url": url, "date_list": [["2099-01-24", "2099-01-24"]]}
    site = Site({TSUKUBA_CALENDAR.data_url: json.dumps([item]).encode(), url: page.encode()})
    [document] = TSUKUBA_CALENDAR.fetch(site)
    [record] = TSUKUBA_CALENDAR.extract(document, ExtractContext(today=TODAY))
    return record


def test_tsukuba_takes_every_venue_from_the_page_because_its_calendar_has_no_place_for_one():
    record = tsukuba_place("<h3>開催場所</h3><div>働く婦人の家</div><h3>内容</h3><div>パンを作ります</div>")
    assert (record.venue_name, record.city_slug) == ("働く婦人の家", "tsukuba")


def test_tsukuba_leaves_the_venue_empty_when_one_label_holds_the_days_and_the_places_together():
    page = "<h3>日時・場所</h3><div>①1月10日・学園の森三丁目<br>②1月11日・学園の森二丁目</div>"
    assert tsukuba_place(page).venue_name is None


def tsukuba_times(page: str, *days: tuple[str, str]):
    url = "https://www.city.tsukuba.lg.jp/a/1.html"
    dates = [list(day) for day in days or [("2099-01-24", "2099-01-24")]]
    item = {"page_no": 1, "page_name": "親子講座", "url": url, "date_list": dates}
    site = Site({TSUKUBA_CALENDAR.data_url: json.dumps([item]).encode(), url: page.encode()})
    [document] = TSUKUBA_CALENDAR.fetch(site)
    [record] = TSUKUBA_CALENDAR.extract(document, ExtractContext(today=TODAY))
    return [(o.starts_on.isoformat(), o.start_time, o.end_time) for o in record.occurrences]


def held(day: str = "2099年1月24日（土曜日）", hours: str = "午前10時から午後1時まで") -> str:
    return f"<h3>開催日</h3><div><p>{day}</p></div><h3>開催時間</h3><div><p>{hours}</p></div>"


def test_tsukuba_takes_the_hours_from_the_page_because_its_calendar_has_only_days():
    assert tsukuba_times(held()) == [("2099-01-24", time(10), time(13))]
    assert tsukuba_times(held(day="令和81年1月24日(土)")) == [("2099-01-24", time(10), time(13))]
    assert tsukuba_times(held(day="2099年1月24日")) == [("2099-01-24", time(10), time(13))]


@pytest.mark.parametrize(
    "page",
    [
        held(hours="受付 午前9時30分から午前10時まで"),
        held(hours="受付 午前9時30分から<br>午前10時から午後1時まで"),
        held(hours="申込みは午後5時まで"),
        held(hours="2時から4時まで"),
        held(hours=""),
        held(hours="第1部：午前10時から正午まで<br>第2部：午後1時から午後3時まで"),
        held(day="2099年1月25日（日曜日）"),
        held(day="2099年1月24日（日曜日）"),
        held(day="2099年2月30日"),
        held(day="1月24日（土曜日）"),
        held(day="2099年1月24日（土曜日）<br>2099年1月31日（土曜日）"),
        "<h3>開催時間</h3><div>午前10時から午後1時まで</div>",
        held().replace("開催時間", "受付時間"),
        held().replace("開催時間", "窓口受付時間"),
        held().replace("開催日", "申込み締め切り日"),
        held() + "<h3>開催時間</h3><div>午後2時から午後4時まで</div>",
        held().replace("午前10時", "<h4>1組目</h4><p>午前10時"),
    ],
)
def test_tsukuba_leaves_the_hours_empty_unless_the_page_gives_one_held_day_that_is_the_calendars_and_clear_hours(page):
    assert tsukuba_times(page) == [("2099-01-24", None, None)]


def test_tsukuba_gives_the_hours_of_a_page_to_no_day_of_an_event_that_has_several_days_or_a_period():
    several = [("2099-01-24", "2099-01-24"), ("2099-01-31", "2099-01-31")]
    assert tsukuba_times(held(), *several) == [("2099-01-24", None, None), ("2099-01-31", None, None)]
    assert tsukuba_times(held(), ("2099-01-24", "2099-01-26")) == [("2099-01-24", None, None)]


def test_moriya_keeps_the_hours_of_its_calendar_even_when_the_page_words_them_another_way():
    event = moriya_event(1, day="2099/01/24") | {"times": ["午前9時00分から午前11時00分まで"]}
    site = Site({SITE + "event.js": moriya_js(event), SITE + "kosodate/1.html": held().encode()})
    [record] = moriya_records(site)
    assert [(o.start_time, o.end_time) for o in record.occurrences] == [(time(9), time(11))]


def tsukuba_event(page: str | Exception, *days: tuple[str, str], url: str = "https://www.city.tsukuba.lg.jp/a/1.html"):
    item = {"page_no": 1, "page_name": "親子講座", "url": url, "date_list": [list(day) for day in days]}
    pages = {url: page if isinstance(page, Exception) else page.encode()}
    [document] = TSUKUBA_CALENDAR.fetch(Site({TSUKUBA_CALENDAR.data_url: json.dumps([item]).encode(), **pages}))
    [record] = TSUKUBA_CALENDAR.extract(document, ExtractContext(today=TODAY))
    return record


def hours_left(shown, unread) -> bool:
    return "occurrences" not in compare(unread, snapshot(shown), {}, TODAY).plan.updates


LISTED_DAY = ("2099-01-24", "2099-01-24")


def test_tsukuba_keeps_the_hours_of_its_own_page_on_a_day_that_page_does_not_load():
    unread = tsukuba_event(OSError("reset"), LISTED_DAY)
    assert unread.flags == [PAGE_UNREAD, HOURS_UNREAD]
    assert hours_left(tsukuba_event(held(), LISTED_DAY), unread)


def test_tsukuba_does_not_keep_hours_for_an_event_that_links_to_another_site_because_that_page_is_never_read():
    elsewhere = tsukuba_event("", LISTED_DAY, url="https://example.org/1.html")
    assert elsewhere.flags == [PAGE_UNREAD]
    assert not hours_left(tsukuba_event(held(), LISTED_DAY), elsewhere)


def test_an_event_of_several_days_or_a_period_is_not_waiting_for_hours_because_its_page_never_gives_them():
    for days in ([LISTED_DAY, ("2099-01-31", "2099-01-31")], [("2099-01-24", "2099-01-26")]):
        assert tsukuba_event(OSError("reset"), *days).flags == [PAGE_UNREAD]


@pytest.mark.parametrize(
    ("listed", "kept"),
    [
        ({"times": [], "time_texts": ""}, True),
        ({"times": None, "time_texts": " "}, True),
        ({"times": [], "time_texts": "時間は未定です"}, False),
        ({"times": ["未定"]}, False),
    ],
)
def test_moriya_keeps_the_hours_on_a_day_the_page_does_not_load_only_when_its_calendar_says_nothing_about_them(
    listed, kept
):
    def record(page: bytes | Exception, **fields):
        event = moriya_event(1, day="2099/01/24") | fields
        [found] = moriya_records(Site({SITE + "event.js": moriya_js(event), SITE + "kosodate/1.html": page}))
        return found

    unread = record(OSError("reset"), **listed)
    assert unread.flags == [PAGE_UNREAD, *([HOURS_UNREAD] if kept else [])]
    assert hours_left(record(held().encode()), unread) is kept


def test_moriya_does_not_keep_hours_for_an_event_that_links_to_another_site():
    event = moriya_event(1) | {"url": "https://example.org/1.html"}
    [record] = moriya_records(Site({SITE + "event.js": moriya_js(event)}))
    assert record.flags == [PAGE_UNREAD]


def test_the_venue_label_is_only_read_for_the_two_calendars_and_not_wherever_a_page_is_read_for_its_fee():
    assert "venue" not in page_facts(moriya_page(definition("開催場所", "もりりん中央")))


def test_other_city_categories_are_left_to_the_name_and_checkups_stay_out_of_the_childrens_list():
    culture = moriya_page("", "<span>文化・芸術</span>")
    assert moriya_records(moriya_site(culture))[0].category_slug is None
    assert moriya_records(moriya_site(moriya_page(""), title="3歳5か月児健康診査"))[0].category_slug is None


def test_an_event_filed_under_both_festivals_and_children_follows_its_audience_then_its_name_then_the_childrens_label():
    labels = "<span>お祭り・催し</span><span>子ども・子育て</span>"
    everyone = moriya_page(definition("参加資格", "どなたでも"), labels)
    pupils = moriya_page(definition("対象", "小学生とその保護者"), labels)
    assert moriya_records(moriya_site(pupils, title="駅前コンサート"))[0].category_slug == "kids"
    assert moriya_records(moriya_site(everyone, title="駅前コンサート"))[0].category_slug == "music-culture"
    assert moriya_records(moriya_site(everyone, title="お宝さがし"))[0].category_slug == "kids"


def test_a_page_that_does_not_load_leaves_the_calendar_facts_and_marks_the_rest_as_unread():
    [record] = moriya_records(moriya_site(httpx.ReadError("reset")))
    assert (record.name, record.fee_text, record.flags) == ("親子クッキング", None, [PAGE_UNREAD, HOURS_UNREAD])


def test_only_pages_of_coming_events_are_requested():
    site = Site(
        {
            SITE + "event.js": moriya_js(moriya_event(1), moriya_event(2, day="2020/01/30")),
            SITE + "kosodate/1.html": moriya_page(""),
        }
    )
    moriya_records(site)
    assert site.requested == [SITE + "event.js", SITE + "kosodate/1.html"]


def test_stops_asking_after_three_failures_in_a_row_so_a_struggling_site_is_left_alone():
    urls = [f"{SITE}{n}.html" for n in range(6)]
    site = Site({url: httpx.ReadError("reset") for url in urls})
    assert read_pages(site, urls, SITE) == dict.fromkeys(urls)
    assert site.requested == urls[:3]


def test_deleted_pages_do_not_count_as_failures_so_the_pages_after_them_are_still_read():
    urls = [f"{SITE}{n}.html" for n in range(5)]
    request = httpx.Request("GET", SITE)
    gone = httpx.HTTPStatusError("gone", request=request, response=httpx.Response(404, request=request))
    site = Site({**dict.fromkeys(urls[:4], gone), urls[4]: moriya_page(definition("対象", "5歳以上"))})
    pages = read_pages(site, urls, SITE)
    assert pages[urls[0]] is None
    assert pages[urls[4]]["audience"] == "5歳以上"


def test_a_page_that_leads_to_another_page_is_unread_because_its_facts_belong_to_something_else():
    class Moved(Site):
        def get(self, url: str) -> FetchResult:
            return replace(super().get(url), final_url=SITE + "index.html")

    url = SITE + "1.html"
    assert read_pages(Moved({url: moriya_page(definition("費用", "500円"))}), [url], SITE) == {url: None}


def test_a_page_on_another_host_is_not_requested():
    site = Site({})
    assert read_pages(site, ["https://b.example/1.html"], SITE) == {"https://b.example/1.html": None}
    assert site.requested == []


def test_the_same_pages_give_the_same_document_so_an_unchanged_day_is_skipped():
    page = moriya_page(definition("対象", "5歳以上"))
    [first], [second] = MORIYA_EVENTS.fetch(moriya_site(page)), MORIYA_EVENTS.fetch(moriya_site(page))
    assert first.body == second.body


def test_the_tsukuba_calendar_reads_its_pages_too():
    url = "https://www.city.tsukuba.lg.jp/a/1.html"
    item = {"page_no": 1, "page_name": "親子講座", "url": url, "date_list": [["2099-01-24", "2099-01-24"]]}
    page = "<h3>費用</h3><div>一組1,800円</div><h3>参加資格</h3><div>市内在住・在勤の親子</div>".encode()
    site = Site({TSUKUBA_CALENDAR.data_url: json.dumps([item]).encode(), url: page})
    [document] = TSUKUBA_CALENDAR.fetch(site)
    [record] = TSUKUBA_CALENDAR.extract(document, ExtractContext(today=TODAY))
    assert (record.fee_text, record.is_free, record.audiences) == ("一組1,800円", False, ["市内在住・在勤の親子"])
