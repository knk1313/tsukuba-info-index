import json
import re
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.bloom import (
    BLOOM_ADAPTERS,
    KASUMIGAURA_BLOOM,
    RYUGASAKI_BLOOM,
    RYUGASAKI_SPOTS,
    SHIMOTSUMA_BLOOM,
    TORIDE_BLOOM,
)
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.registry import RULE_ADAPTERS

TODAY = date(2027, 4, 5)
SEASONS = Path(__file__).parents[2] / "web" / "src" / "lib" / "seasons"


class Site:
    def __init__(self, *pages: bytes):
        self.pages = list(pages)
        self.asked: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.asked.append(url)
        return FetchResult(url, 200, "text/html", self.pages[len(self.asked) - 1])


def html(body: str) -> bytes:
    return f"<html><body>{body}</body></html>".encode()


def reports(adapter, *pages: str, today: date = TODAY):
    documents = replace(adapter, today=lambda: today).fetch(Site(*(html(page) for page in pages)))
    return [
        (r.guide, r.spot, r.variety, r.observed_on.isoformat(), r.stage, r.words)
        for document in documents
        for r in adapter.extract(document, ExtractContext(today=today))
    ]


def ryugasaki(rows: str, taken="（4月2日撮影）", updated="2027年4月2日", header="開花状況") -> str:
    return (
        f"<h1>市内の桜　開花情報{taken}</h1><p>更新日：{updated}</p>"
        f"<table><caption>桜の開花情報</caption><tr><th>場所</th><th>{header}</th></tr>{rows}</table>"
        "<table><tr><th>場所</th><th>満開</th></tr><tr><td>般若院</td><td>3月26日</td></tr></table>"
    )


def test_ryugasaki_gives_each_place_in_the_table_its_state_on_the_day_the_photos_were_taken():
    rows = (
        "<tr><td>般若院</td><td>散り始め</td></tr><tr><td>龍ヶ岡公園</td><td>満開</td></tr>"
        "<tr><td>森林公園（アドベンチャーバレー龍ケ崎）</td><td>7分咲き</td></tr>"
        "<tr><td>ふるさとふれあい公園</td><td>つぼみ</td></tr>"
    )
    assert reports(RYUGASAKI_BLOOM, ryugasaki(rows)) == [
        ("sakura", "furusato-park", None, "2027-04-02", "bud", "つぼみ"),
        ("sakura", "forest-park", None, "2027-04-02", "peak", "7分咲き"),
        ("sakura", "ryugaoka-park", None, "2027-04-02", "peak", "満開"),
        ("sakura", "hannyain", None, "2027-04-02", "falling", "散り始め"),
    ]


ONE_ROW = "<tr><td>般若院</td><td>満開</td></tr>"


@pytest.mark.parametrize(
    "page",
    [
        ryugasaki(ONE_ROW, taken=""),
        ryugasaki(ONE_ROW, updated="2027年1月5日"),
        ryugasaki(ONE_ROW, header="状況"),
        ryugasaki(""),
    ],
    ids=["no day in the title", "photo day after the update", "another table", "no rows"],
)
def test_ryugasaki_records_an_error_instead_of_guessing_when_the_page_no_longer_tells_the_day_or_the_state(page):
    with pytest.raises(PermanentExtractError):
        reports(RYUGASAKI_BLOOM, page)


def test_ryugasaki_ignores_a_place_that_is_not_on_the_cherry_blossom_page():
    page = ryugasaki(ONE_ROW + "<tr><td>新しい公園</td><td>満開</td></tr>")
    assert [spot for _, spot, *_ in reports(RYUGASAKI_BLOOM, page)] == ["hannyain"]


TORIDE_LIST = (
    '<a href="/a/kawazu2026.html">令和8年の市庁舎河津桜開花情報（3月9日現在）</a>'
    '<a href="/a/light.html">さくらライトアップを開催します</a>'
    '<a href="/a/kawazu2027.html">令和9年の市庁舎河津桜開花情報（3月2日現在）</a>'
)


def test_toride_reads_the_dated_headings_and_leaves_out_those_that_do_not_tell_the_state_of_the_whole_row_of_trees():
    page = (
        "<h1>令和9年の市庁舎河津桜開花情報</h1><h2>3月9日　日陰の木が満開になりました</h2><p>ほかは満開です。</p>"
        "<h2>3月2日　満開で見頃を迎えました</h2><h2>2月27日　メジロがやってきました</h2>"
        "<h2>2月24日　六分咲きとなりました</h2><h2>これまでの開花確認日</h2><ul><li>令和8年　1月28日</li></ul>"
    )
    assert reports(TORIDE_BLOOM, TORIDE_LIST, page) == [
        ("sakura", "toride-city-hall", None, "2027-02-24", "peak", "6分咲き"),
        ("sakura", "toride-city-hall", None, "2027-03-02", "peak", "満開"),
    ]


def test_opens_the_page_of_the_newest_year_since_the_city_makes_a_new_address_each_year():
    site = Site(html(TORIDE_LIST), html("<h1>令和9年</h1>"))
    replace(TORIDE_BLOOM, today=lambda: TODAY).fetch(site)
    assert site.asked[1] == "https://www.city.toride.ibaraki.jp/a/kawazu2027.html"


def test_never_follows_a_listed_link_to_another_site():
    site = Site(html('<a href="https://example.com/x">令和9年の市庁舎河津桜開花情報</a>'))
    replace(TORIDE_BLOOM, today=lambda: TODAY).fetch(site)
    assert len(site.asked) == 1


def test_records_an_error_without_failing_the_whole_import_when_the_list_has_no_page_of_reports_yet():
    with pytest.raises(PermanentExtractError):
        reports(SHIMOTSUMA_BLOOM, '<a href="/news/page1.html">菊まつり</a>')


def test_shimotsuma_reads_the_captions_of_the_two_places_under_cherry_blossoms_only():
    listing = (
        '<a href="/news/page1.html">ホーミックふれあい公園コスモスの開花情報（10月21日更新）</a>'
        '<a href="/news/page3.html">【4月3日更新】～花のまちしもつま～開花情報！</a>'
        '<a href="/news/page2.html">【3/18更新】～花のまちしもつま～開花情報！</a>'
    )
    page = (
        "<h3><em>桜：</em>観桜苑・南岸遊歩道</h3>"
        "<h4>2027年4月3日撮影＠多賀谷城跡公園 【見頃】</h4><h4>2027年4月3日撮影＠砂沼南岸遊歩道【見頃】</h4>"
        "<h4>2027年3月27日撮影＠観桜苑周辺【咲き始め一部見頃】</h4><h4>観桜苑桜(4)</h4><h4>2027年3月20日撮影＠観桜苑</h4>"
        "<h3>ポピー：小貝川</h3><h4>2027年4月4日撮影＠観桜苑周辺【満開】</h4>"
    )
    assert reports(SHIMOTSUMA_BLOOM, listing, page) == [
        ("sakura", "kanoen", None, "2027-03-27", "opening", "咲き始め"),
        ("sakura", "sanuma", None, "2027-04-03", "peak", "見ごろ"),
    ]


KASUMIGAURA_LIST = (
    '<h2><a href="page9.html">令和9年公園内花木の開花状況</a></h2>'
    '<h2><a href="page8.html">令和8年公園内開花状況</a></h2>'
)


def test_kasumigaura_dates_each_paragraph_by_the_line_above_it_and_splits_it_by_kind_of_tree():
    page = (
        "<h1>令和9年公園内花木の開花状況</h1><article><h3>令和9年 花木の開花状況</h3>"
        "<p><strong>5月1日<br>藤が満開です。</strong></p>"
        "<p><strong>4月1日<br>ソメイヨシノが満開です。</strong></p><div><img><p>枝垂れ桜も満開です</p></div>"
        "<p><strong>2月19</strong><strong>日<br>梅の花が咲き始めました。</strong></p></article>"
    )
    assert reports(KASUMIGAURA_BLOOM, KASUMIGAURA_LIST, page, today=date(2027, 5, 2)) == [
        ("ume", "kasumigaura-park", None, "2027-02-19", "opening", "咲き始め"),
        ("sakura", "kasumigaura-park", "ソメイヨシノ", "2027-04-01", "peak", "満開"),
        ("sakura", "kasumigaura-park", "枝垂れ桜", "2027-04-01", "peak", "満開"),
    ]


def test_kasumigaura_does_not_take_a_day_inside_a_sentence_for_the_day_of_a_new_report():
    page = (
        "<h1>令和9年公園内花木の開花状況</h1><article><p>4月1日<br>ソメイヨシノが満開です。<br>"
        "4月10日から工事をします。<br>枝垂れ桜は散り始めました。</p></article>"
    )
    assert {on for *_, on, _, _ in reports(KASUMIGAURA_BLOOM, KASUMIGAURA_LIST, page)} == {"2027-04-01"}


@pytest.mark.parametrize("line", ["4月2日", "4月2日（金）", "4月2日（金曜日）", "令和9年4月2日", "4月2日更新"])
def test_kasumigaura_reads_the_day_in_the_ways_a_city_may_write_it(line):
    page = f"<h1>令和9年公園内花木の開花状況</h1><article><p>{line}<br>ソメイヨシノが満開です。</p></article>"
    assert [on for *_, on, _, _ in reports(KASUMIGAURA_BLOOM, KASUMIGAURA_LIST, page)] == ["2027-04-02"]


@pytest.mark.parametrize("line", ["4月2日・3日", "4月2日（金）・3日（土）", "4月2日頃", "4/2", "昨年の様子"])
def test_kasumigaura_drops_a_paragraph_under_an_unclear_day_instead_of_giving_it_the_day_above(line):
    page = (
        "<h1>令和9年公園内花木の開花状況</h1><article><p>4月4日<br>ソメイヨシノは葉桜になりました。</p>"
        f"<p>{line}<br>ソメイヨシノが満開です。</p></article>"
    )
    assert [(on, words) for *_, on, _, words in reports(KASUMIGAURA_BLOOM, KASUMIGAURA_LIST, page)] == [
        ("2027-04-04", "葉桜")
    ]


def test_goes_by_the_year_written_beside_a_day_so_a_photo_of_last_year_never_looks_new():
    page = "<h1>令和9年の市庁舎河津桜開花情報</h1><h2>令和8年3月2日　満開です</h2>"
    assert [on for *_, on, _, _ in reports(TORIDE_BLOOM, TORIDE_LIST, page)] == ["2026-03-02"]


def test_shimotsuma_never_takes_other_flowers_at_the_same_garden_for_its_cherry_trees():
    listing = '<a href="/news/page3.html">～花のまちしもつま～開花情報！</a>'
    page = "<h3>桜：観桜苑</h3><h4>2027年4月3日撮影＠観桜苑の菜の花【満開】</h4>"
    with pytest.raises(PermanentExtractError):
        reports(SHIMOTSUMA_BLOOM, listing, page)


@pytest.mark.parametrize(
    ("adapter", "pages", "link"),
    [
        (
            KASUMIGAURA_BLOOM,
            (
                KASUMIGAURA_LIST,
                "<h1>令和9年 公園内お花開花状況</h1><article><p>4月2日</p><p>ソメイヨシノが満開です。</p></article>",
            ),
            "https://www.city.tsuchiura.lg.jp/",
        ),
        (
            TORIDE_BLOOM,
            (TORIDE_LIST, "<h1>令和9年の市庁舎河津桜開花情報</h1><h2>3月2日 満開です</h2>"),
            "https://www.city.toride.ibaraki.jp/",
        ),
        (
            SHIMOTSUMA_BLOOM,
            (
                '<a href="/news/page3.html">【4月3日更新】～花のまちしもつま～開花情報！</a>',
                "<h3>桜：観桜苑</h3><h4>2027年4月3日撮影＠観桜苑周辺【満開】</h4>",
            ),
            "https://www.shimotsuma-kankou.jp/",
        ),
        (
            RYUGASAKI_BLOOM,
            (ryugasaki(ONE_ROW),),
            "https://www.city.ryugasaki.ibaraki.jp/kanko/kankokyokai/kankospot/park/kaikajyouhou.html",
        ),
    ],
    ids=lambda value: value.spec.slug if hasattr(value, "spec") else "",
)
def test_links_to_the_top_page_of_a_site_that_asks_others_to_link_there_and_not_to_inner_pages(adapter, pages, link):
    documents = replace(adapter, today=lambda: TODAY).fetch(Site(*(html(page) for page in pages)))
    records = [r for d in documents for r in adapter.extract(d, ExtractContext(today=TODAY))]
    assert {str(record.source_url) for record in records} == {link}


def test_drops_a_report_dated_after_today_which_can_only_be_a_typing_mistake():
    page = "<h1>令和9年の市庁舎河津桜開花情報</h1><h2>4月9日 満開です</h2><h2>3月2日 満開です</h2>"
    assert [on for *_, on, _, _ in reports(TORIDE_BLOOM, TORIDE_LIST, page)] == ["2027-03-02"]


def test_dates_reports_by_the_year_in_the_title_so_last_years_page_never_looks_new_in_january():
    page = "<h1>令和8年の市庁舎河津桜開花情報</h1><h2>1月28日 開花を確認しました</h2>"
    assert [on for *_, on, _, _ in reports(TORIDE_BLOOM, TORIDE_LIST, page, today=date(2027, 1, 29))] == ["2026-01-28"]


@pytest.mark.parametrize("adapter", BLOOM_ADAPTERS, ids=lambda a: a.spec.slug)
def test_asks_the_site_for_nothing_from_june_to_december_when_no_one_reports_plum_or_cherry_blossoms(adapter):
    site = Site()
    assert replace(adapter, today=lambda: date(2027, 6, 1)).fetch(site) == []
    assert replace(adapter, today=lambda: date(2027, 12, 31)).fetch(site) == []
    assert site.asked == []


def test_saves_only_the_dated_lines_not_the_page_so_a_visit_counter_does_not_make_the_page_look_changed():
    page = "<h1>令和9年の市庁舎河津桜開花情報</h1><h2>3月2日 満開です</h2><p>閲覧数 {}</p>"
    bodies = [
        replace(TORIDE_BLOOM, today=lambda: TODAY).fetch(Site(html(TORIDE_LIST), html(page.format(n))))[0].body
        for n in (1, 2)
    ]
    assert bodies[0] == bodies[1]
    assert json.loads(bodies[0]) == [{"on": "2027-03-02", "spot": "toride-city-hall", "text": "満開です"}]


def test_uses_only_place_ids_that_the_plum_and_cherry_pages_have():
    ids = {
        guide: set(re.findall(r'\bid: "([a-z0-9-]+)"', (SEASONS / f"{guide}.ts").read_text(encoding="utf-8")))
        for guide in ("ume", "sakura")
    }
    assert {*RYUGASAKI_SPOTS.values(), "toride-city-hall", "sanuma", "kanoen", "kasumigaura-park"} <= ids["sakura"]
    assert "kasumigaura-park" in ids["ume"]


def test_runs_with_every_daily_import_without_ai():
    assert {adapter.spec.slug for adapter in BLOOM_ADAPTERS} <= set(RULE_ADAPTERS)
