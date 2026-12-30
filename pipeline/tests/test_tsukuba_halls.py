from datetime import date, time

import pytest

from tsukuba_pipeline.adapters import tsukuba_halls
from tsukuba_pipeline.adapters.base import EVENT_PICKS_SLUG, ExtractContext, standing
from tsukuba_pipeline.adapters.tsukuba_halls import LIST_URL, TSUKUBA_HALLS, listed_days, parse_list, stated_times
from tsukuba_pipeline.dedupe import is_same_room
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.reconcile import PAGE_READ
from tsukuba_pipeline.registry import RULE_ADAPTERS

TODAY = date(2026, 12, 28)
HEADER = "<tr><th>公演名</th><th>日程</th><th>場所</th><th>備考</th></tr>"


def row(
    name="新春コンサート", days="2027年1月16日（土）", venue="つくばカピオ<br>ホール", note="無料", page="027598"
) -> str:
    link = f'<a href="/exhibition/{page}/">{name}</a>'
    return f"<tr><th>{link}</th><td>{days}</td><td>{venue}</td><td>{note}</td></tr>"


def listing(*rows: str) -> bytes:
    calendar = "<table><tr><th>日</th><th>月</th></tr></table>"
    return f"<html><body>{calendar}<table>{HEADER}{''.join(rows)}</table></body></html>".encode()


def page(
    when="2027年1月16日（土）<br>開場 10：10 / 開演 10：40", fee="無料", organizer="テスト協会", cell="th"
) -> bytes:
    lines = {"開催日時": when, "会場": "つくばカピオ<br>ホール", "主催者": organizer, "入場方法": fee}
    rows = "".join(f"<tr><{cell}>{label}</{cell}><td>{text}</td></tr>" for label, text in lines.items())
    return f"<html><body><table><tr></tr></table><table>{rows}</table></body></html>".encode()


class Site:
    def __init__(self, pages: dict[str, bytes | Exception]):
        self.pages = pages
        self.asked: list[str] = []

    def get(self, url: str) -> FetchResult:
        self.asked.append(url)
        found = self.pages.get(url.removeprefix(LIST_URL).strip("/"), RuntimeError(url))
        if isinstance(found, Exception):
            raise found
        return FetchResult(url, 200, "text/html", found, final_url=url)


@pytest.fixture(autouse=True)
def _today(monkeypatch):
    monkeypatch.setattr(tsukuba_halls, "japan_today", lambda: TODAY)


def read(list_row: str, detail: bytes, today: date = TODAY):
    [document] = TSUKUBA_HALLS.fetch(Site({"": listing(list_row), "027598": detail}))
    return TSUKUBA_HALLS.extract(document, ExtractContext(today))


def test_is_read_every_day_without_ai_before_the_hand_checked_events():
    assert RULE_ADAPTERS["tsukuba-cultural-foundation"] is TSUKUBA_HALLS
    assert list(RULE_ADAPTERS)[-2:] == ["tsukuba-cultural-foundation", EVENT_PICKS_SLUG]
    assert not TSUKUBA_HALLS.spec.open_data


def test_takes_the_name_day_start_venue_and_fee_and_links_the_page():
    [event] = read(row(), page(fee="一般（小学生以上）2,000円<br>0歳から未就学児 1,000円"))
    assert (event.name, event.venue_name, event.city_slug) == ("新春コンサート", "つくばカピオ ホール", "tsukuba")
    assert [(o.starts_on, o.start_time, o.end_time) for o in event.occurrences] == [
        (date(2027, 1, 16), time(10, 40), None)
    ]
    assert (event.fee_text, event.is_free) == ("一般(小学生以上)2,000円 0歳から未就学児 1,000円", False)
    assert event.organizer_name is None
    assert event.source_url == event.official_url == f"{LIST_URL}027598/"
    assert event.external_key == "027598"
    assert event.summary is None


def test_reads_the_foundations_own_pages_whose_labels_are_plain_cells_beside_other_tables():
    detail = (
        "<table><tr><td>日時</td><td>2027年1月16日（土）18:30開演（18:00開場）</td></tr>"
        "<tr><td>料金</td><td>全席自由（税込）<br>一般 3,500円"
        "<ul><li>※ 財団（029-856-7007）まで</li></ul></td></tr></table>"
        "<table><tr><td>2026年12月8日（火）</td><td>18:30開演</td></tr></table>"
    ).encode()
    [event] = read(row(), detail)
    assert [o.start_time for o in event.occurrences] == [time(18, 30)]
    assert event.fee_text == "全席自由(税込) 一般 3,500円"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("開場 10：10 / 開演 10：40", [("10:40", None)]),
        ("18:30開演（18:00開場）", [("18:30", None)]),
        ("14：00開演", [("14:00", None)]),
        ("開始 13：00", [("13:00", None)]),
        ("1部 開場 11:00/開演 11:30<br>2部 開場 16:00/開演 16:30", [("11:30", None), ("16:30", None)]),
        ("Aプログラム10：45開演、Bプログラム14：45開演", [("10:45", None), ("14:45", None)]),
        (
            "1部 10:00～12:30（開場 9:30）<br>2部 13:30～16:00（開場 13:00）",
            [("10:00", "12:30"), ("13:30", "16:00")],
        ),
        (
            "午前の部 11：00～11：30（受付 10：20 開始）<br>午後の部 14：30～15：30（受付 13：50 開始）",
            [("11:00", "11:30"), ("14:30", "15:30")],
        ),
        ("　開場　：11:00〜（観客）<br>競技開始：11:40<br>競技終了：17:00", [("11:40", None)]),
        ("開場 17:30<br>開演 18:00<br>終演 20:00", [("18:00", None)]),
        ("開演 18:00（開場 17:30）<br>終演 20:00", [("18:00", None)]),
        ("開始 10:00<br>終了 16:00", [("10:00", None)]),
        ("開演 18:00<br>開場 17:30", [("18:00", None)]),
        ("開演18:00 開場17:30", [("18:00", None)]),
        ("17:30 開場 18:00 開演", [("18:00", None)]),
        ("開演 10:00 リハーサル 9:00", [("10:00", None)]),
        ("物販開始 12:00<br>開場 13:00<br>開演 14:00", [("14:00", None)]),
        ("受付開始 9:30<br>開演 10:00", [("10:00", None)]),
        ("受付時間 9:00〜10:00<br>開演 10:30", [("10:30", None)]),
        ("開場時間 13:00〜<br>試合時間 14:05〜16:00頃終了予定", [("14:05", None)]),
        ("開場時間　13：00<br>試合時間　14：05<br>終了時間　16：00予定", [("14:05", None)]),
        ("Dプログラム10：45開演　Eプログラム14：45開演", [("10:45", None), ("14:45", None)]),
    ],
)
def test_reads_the_start_and_never_the_time_the_doors_open(text, expected):
    [event] = read(row(), page(when=f"2027年1月16日（土）<br>{text}"))
    clock = [(f"{o.start_time:%H:%M}", o.end_time and f"{o.end_time:%H:%M}") for o in event.occurrences]
    assert clock == expected


@pytest.mark.parametrize(
    "text",
    [
        "10:00",
        "開場 10:00",
        "12:00開演 12:00開演",
        "",
        "午後2：00開演",
        "PM2:00開演",
        "24:00開演",
        "開演 14:00頃",
        "開場時間 13:00〜16:00",
        "開演 10:00<br>交流会 12:00",
        "開場時間 13:00<br>試合時間 14:05頃<br>終了時間 16:00予定",
        "開場時間 13:00<br>試合時間 90分",
        "開場時間 13:00<br>終了時間 16:00予定",
    ],
)
def test_leaves_the_time_out_when_what_it_means_is_not_written(text):
    [event] = read(row(), page(when=f"2027年1月16日（土）<br>{text}"))
    assert [(o.starts_on, o.start_time) for o in event.occurrences] == [(date(2027, 1, 16), None)]


def test_gives_each_day_only_the_times_written_after_it():
    when = ["★2027年1月 9日（土）", "Aプログラム10：45開演", "★2027年1月10日（日）", "Dプログラム14：45開演"]
    assert stated_times(when) == {
        date(2027, 1, 9): [(time(10, 45), None)],
        date(2027, 1, 10): [(time(14, 45), None)],
    }


def test_the_days_come_from_the_list_and_a_page_that_names_another_day_gives_no_time():
    [event] = read(row(), page(when="2027年1月17日（日）<br>開演 10:00"))
    assert [(o.starts_on, o.start_time) for o in event.occurrences] == [(date(2027, 1, 16), None)]


def test_reads_several_days_and_periods():
    assert listed_days("2027年1月9日（土） 2027年1月10日（月・祝）") == [
        (date(2027, 1, 9), date(2027, 1, 9)),
        (date(2027, 1, 10), date(2027, 1, 10)),
    ]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("2027年1月9日（土）～2027年1月12日（火）", [(9, 12)]),
        ("2027年1月9日（土）〜12日（火）", [(9, 12)]),
        ("2027年1月9日（土）ー1月12日（火）", [(9, 12)]),
        ("2027年1月9日（土）から2027年1月12日（火）", [(9, 12)]),
        ("2027年1月9日（土）・10日（日）", [(9, 9), (10, 10)]),
        ("2027年1月9日（土）、1月10日（日）", [(9, 9), (10, 10)]),
        ("令和9年1月9日（土）", [(9, 9)]),
        ("2027/1/9", [(9, 9)]),
        ("ー", []),
        ("1月9日（土）", []),
        ("2027年1月32日", []),
    ],
)
def test_reads_a_day_or_period_written_short_and_nothing_without_a_year(text, expected):
    assert listed_days(text) == [(date(2027, 1, begin), date(2027, 1, end)) for begin, end in expected]


def test_one_page_listed_on_two_rows_is_one_event_on_both_days():
    rows = row(days="2027年1月16日（土）"), row(days="2027年1月17日（日）")
    [found] = parse_list(listing(*rows), TODAY)
    assert listed_days(found["days"]) == [(date(2027, 1, 16),) * 2, (date(2027, 1, 17),) * 2]


@pytest.mark.parametrize(
    "left_out",
    [
        row(days="ー", name="つくばカピオ １月催物一覧"),
        row(note="無料（関係者のみ）"),
        row(days="2026年12月26日（土）"),
        row(name="第36回ピアノ発表会"),
        row(name="クラブチーム団体戦大会"),
        row(name="アルボラーダ スクール対抗戦"),
        row(page="../other/1"),
    ],
    ids=["monthly table", "closed to the public", "over", "recital", "club match", "school match", "another page"],
)
def test_leaves_out_what_a_visitor_would_not_look_for(left_out):
    assert parse_list(listing(left_out), TODAY) == []


def test_keeps_a_meeting_that_presents_research():
    assert len(parse_list(listing(row(name="令和8年度 研究発表会")), TODAY)) == 1


def test_leaves_out_an_event_whose_own_page_says_it_is_closed_to_the_public():
    assert read(row(), page(fee="※関係者のみ")) == []


def test_a_note_that_the_tickets_are_gone_is_not_part_of_the_name():
    [event] = read(row(name="第19回つくばで第九（予定枚数終了）"), page())
    assert event.name == "第19回つくばで第九"


@pytest.mark.parametrize(
    ("name", "venue", "category"),
    [
        ("令和8年度建築研究所講演会", "つくばカピオ<br>ホール", "exhibition-workshop"),
        ("べとオケ番外編vol.2", "ノバホール", "music-culture"),
        ("全日本ラート競技選手権大会", "つくばカピオ<br>アリーナ", "sports"),
    ],
)
def test_a_name_that_tells_no_category_takes_the_one_its_room_is_built_for(name, venue, category):
    [event] = read(row(name=name, venue=venue), page())
    assert event.category_slug == category


@pytest.mark.parametrize(
    ("changed", "status"),
    [
        ({"name": "【中止】新春コンサート"}, "cancelled"),
        ({"name": "新春コンサート（公演中止）"}, "cancelled"),
        ({"name": "【公演延期】新春コンサート"}, "postponed"),
        ({"note": "公演中止"}, "cancelled"),
        ({"note": "開催は中止になりました"}, "cancelled"),
        ({"days": "2027年1月16日（土）【公演中止】"}, "cancelled"),
        ({"note": "荒天の場合は中止"}, "unknown"),
        ({"note": "無料 ※雨天中止"}, "unknown"),
        ({"note": "無料"}, "unknown"),
    ],
)
def test_a_mark_that_an_event_is_called_off_is_followed_wherever_the_list_puts_it(changed, status):
    [event] = read(row(**changed), page())
    assert event.event_status == status


@pytest.mark.parametrize(
    ("fee", "expected"),
    [
        ("無料", ("無料", True)),
        (
            "全席自由<br>無料（<del>要予約</del>）<br><del>予約はこちら</del><br>※未就学児入場不可",
            ("全席自由 無料", True),
        ),
        ("＜自由席＞<br>無料", ("<自由席> 無料", True)),
        ("有料<br>1部 5,000円", ("有料 1部 5,000円", False)),
        ("無料（※予約制）", ("無料(予約制)", True)),
        ("一般 2,000円（※当日500円増）", ("一般 2,000円(当日500円増)", False)),
        ("無料<br>予約 09012345678", ("無料", True)),
        ("無料<br>予約 03−6379−9770", ("無料", True)),
        ("無料<br>TEL 029(858)0757", ("無料", True)),
        ("平成18年4月2日から平成19年4月1日生まれの方", (None, None)),
    ],
)
def test_the_fee_is_what_stands_without_struck_out_text_and_notes_that_change_no_price(fee, expected):
    [event] = read(row(), page(fee=fee))
    assert (event.fee_text, event.is_free) == expected


@pytest.mark.parametrize(
    ("fee", "expected"),
    [
        (
            "[全席自由]<br>前売り 500円<br>当日 700円<br>チケット購入は<a href='/x'>こちら</a>",
            ("[全席自由] 前売り 500円 当日 700円", False),
        ),
        ("無料（※事前予約制）<br><a href='/x'>ご予約はこちら</a><br>※未就学児入場可", ("無料(事前予約制)", True)),
        ("[全席自由]<br>1,000円<br>ノバホール窓口にてチケット取扱中", ("[全席自由] 1,000円", False)),
        ("[全席自由]<br>2,000円<br>ノバホール窓口にてチケット取扱予定", ("[全席自由] 2,000円", False)),
        (
            "有料<br>（一般 3,000円　小学生 500円）<br>ただし、茨城県民小中学生優待招待あり<br>"
            "（一般 2,800円　小学生無料）<br><a href='/x'>HP チケット情報（外部サイト）</a>",
            ("有料 (一般 3,000円 小学生 500円) ただし、茨城県民小中学生優待招待あり (一般 2,800円 小学生無料)", False),
        ),
        (
            "全席自由（税込）<br>一般 3,000円（当日500円増し）<br>TCFメンバーズ 2,800円<br>"
            "未就学児の入場はご遠慮ください<br>TCFメンバーズ割引は1人4枚まで、当日券適用不可<br>"
            "駐車場には限りがございます。公共交通機関でのご来場をお願いいたします<br>"
            "当公演は、つくばシニア割対象公演です<br>前売で完売した場合、当日券の販売はございません",
            (
                "全席自由(税込) 一般 3,000円(当日500円増し) TCFメンバーズ 2,800円 "
                "TCFメンバーズ割引は1人4枚まで、当日券適用不可 当公演は、つくばシニア割対象公演です",
                False,
            ),
        ),
        (
            "一般 3,500円<br>お車のお客様は、最寄りの有料駐車場をご利用ください",
            ("一般 3,500円", False),
        ),
        ("無料<br>駐車場は有料です", ("無料", True)),
        (
            "全席自由（税込）<br>一般 1ライブ 3,500円<br>都合により、出演者・内容等は変更となる場合がございます<br>"
            "開場時間は天候等の都合により早まる場合がございます<br>料金支払い後の変更・キャンセルはいたしかねます",
            ("全席自由(税込) 一般 1ライブ 3,500円", False),
        ),
    ],
)
def test_lines_on_how_to_buy_a_ticket_or_where_to_park_are_not_part_of_the_fee(fee, expected):
    [event] = read(row(), page(fee=fee))
    assert (event.fee_text, event.is_free) == expected


@pytest.mark.parametrize(
    ("fee", "expected"),
    [
        (
            "一般3,000円　<br>高校生以下2,000円<br>※当日券は各500円増し<br>※未就学児入場不可",
            "一般3,000円 高校生以下2,000円 当日券は各500円増し",
        ),
        ("一般 2,000円 ※当日は2,500円", "一般 2,000円 当日は2,500円"),
        ("一般 2,000円<br>※2歳以下は膝上鑑賞無料", "一般 2,000円 2歳以下は膝上鑑賞無料"),
        ("一般 2,000円<br>※学生は500円引き。詳しくは財団（029-856-7007）まで", "一般 2,000円 学生は500円引き"),
        ("学生 1,500円<br>※座席指定券配布 午前の部9：00", "学生 1,500円"),
        ("一般 2,000円<br>※当日券の販売はございません", "一般 2,000円"),
        ("一般 2,000円<br>※車椅子席は 029-856-7007 まで", "一般 2,000円"),
        ("一般 2,000円<br>※前売2,000円の払い戻しはできません", "一般 2,000円"),
        ("一般 2,000円<br>※当日券の販売は2,500円", "一般 2,000円 当日券の販売は2,500円"),
        ("一般 2,000円<br>※前売は1,800円で販売", "一般 2,000円 前売は1,800円で販売"),
        ("一般 2,000円<br>※学生は半額", "一般 2,000円 学生は半額"),
        ("一般 2,000円<br>※シニア割引あり", "一般 2,000円 シニア割引あり"),
        ("一般 2,000円<br>※4才以下は無料", "一般 2,000円 4才以下は無料"),
        ("一般 2,000円<br>※一般の方も円滑にご案内します", "一般 2,000円"),
        ("一般 2,000円<br>※当日パンフレット500円", "一般 2,000円"),
        ("一般 2,000円<br>※当日グッズを1,000円から用意", "一般 2,000円"),
        ("一般 2,000円<br>※当日CDを2,500円で販売", "一般 2,000円"),
        ("一般 2,000円<br>※当日の物販は500円から", "一般 2,000円"),
        ("一般 2,000円<br>※当日の駐車は500円", "一般 2,000円"),
        ("無料<br>※パンフレットは500円", "無料"),
    ],
)
def test_a_note_stays_in_the_fee_only_when_it_says_who_pays_another_amount_or_when(fee, expected):
    [event] = read(row(), page(fee=fee))
    assert event.fee_text == expected


@pytest.mark.parametrize(
    "note",
    [
        "お子様 500円",
        "子ども500円",
        "子供500円",
        "こども500円",
        "幼児500円",
        "シニア1,000円",
        "高齢の方 1,000円",
        "親子1,000円",
        "ペア1,500円",
        "友の会 500円",
        "指定席は1,000円",
        "自由席は1,000円",
    ],
)
def test_an_event_free_for_some_is_not_free_when_a_note_names_who_or_which_seat_pays(note):
    [event] = read(row(), page(fee=f"無料<br>※{note}"))
    assert (event.fee_text, event.is_free) == (f"無料 {note}", False)


@pytest.mark.parametrize(
    ("line", "is_free"),
    [
        ("※2階席は1,000円", None),
        ("※資料代 500 円", None),
        ("※指定席は1,000円。申込はこちら", False),
        ("※指定席1,000円の申込はこちら", None),
        ("※指定席は1,000円（029-856-7007）", None),
        ("指定席 1,000円 電話 029-856-7007", None),
        ("※パンフレットは500円", True),
        ("※グッズは500円から", True),
        ("※物販は500円から", True),
        ("※CDを2,500円で販売", True),
        ("※駐車場は1回500円", True),
        ("※円滑な進行にご協力ください", True),
    ],
)
def test_an_amount_left_out_of_a_free_fee_makes_it_unknown_unless_it_is_for_goods_or_parking(line, is_free):
    [event] = read(row(), page(fee=f"無料<br>{line}"))
    assert event.is_free is is_free


def test_the_saved_page_tells_that_an_amount_was_left_out_but_not_the_phone_number_beside_it():
    detail = page(fee="無料<br>指定席 1,000円 電話 029-856-7007")
    [document] = TSUKUBA_HALLS.fetch(Site({"": listing(row()), "027598": detail}))
    assert "029-" not in document.body.decode()


def test_a_fee_too_long_with_its_notes_is_left_out_because_the_price_without_them_would_mislead():
    [event] = read(row(), page(fee="一般 2,000円<br>" * 11 + "※当日券は各500円増し"))
    assert (event.fee_text, event.is_free) == (None, False)


@pytest.mark.parametrize(
    ("line", "audiences"),
    [
        ("※未就学児入場不可", ["未就学児入場不可"]),
        ("未就学児入場不可", ["未就学児入場不可"]),
        ("※未就学児入場可", ["未就学児入場可"]),
        ("未就学児の入場はご遠慮ください", ["未就学児の入場はご遠慮ください"]),
        ("※4歳以上入場可。託児は 029-856-7007 まで", ["4歳以上入場可"]),
        ("未就学児はご入場いただけません", ["未就学児はご入場いただけません"]),
        ("※未就学児はご入場いただけません", ["未就学児はご入場いただけません"]),
        ("未就学児の鑑賞は頂けません", ["未就学児の鑑賞は頂けません"]),
        ("未就学児不可", ["未就学児不可"]),
        ("※入場は未就学児不可", ["入場は未就学児不可"]),
        ("4才以上入場可", ["4才以上入場可"]),
        ("※小学生以下は保護者同伴", ["小学生以下は保護者同伴"]),
        ("※未就学児入場不可<br>※未就学児入場不可", ["未就学児入場不可"]),
        ("※車椅子でご来場の方は事前にご連絡ください", []),
        ("※事前予約の方を優先してご案内させていただきます", []),
        ("※未就学児のご入場は、ほかのお客様の鑑賞の妨げになるおそれがあるため、固くお断りいたします", []),
    ],
)
def test_who_may_enter_goes_to_the_audience_and_never_into_the_fee(line, audiences):
    [event] = read(row(), page(fee=f"無料<br>{line}"))
    assert (event.audiences, event.fee_text, event.is_free) == (audiences, "無料", True)


def test_an_age_line_that_states_a_price_is_part_of_the_fee_and_not_of_the_audience():
    [event] = read(row(), page(fee="小学生以下 500円<br>2歳以下膝上鑑賞無料・3歳以上有料"))
    assert (event.audiences, event.fee_text) == ([], "小学生以下 500円 2歳以下膝上鑑賞無料・3歳以上有料")


def test_the_page_counts_as_read_so_that_a_condition_it_no_longer_states_is_withdrawn():
    [event] = read(row(), page())
    assert PAGE_READ in event.flags


@pytest.mark.parametrize(
    ("note", "fee", "expected"),
    [
        ("無料・事前申込制", "無料", ("無料(事前申込制)", True)),
        ("＜自由席＞無料（要事前申込）", "＜自由席＞<br>無料", ("<自由席> 無料(要事前申込)", True)),
        ("3,000円（要予約）", "一般 3,000円", ("一般 3,000円 要予約", False)),
        (
            "無料（要予約）",
            "無料（事前予約・当日申し込み両方可能）<br>※事前予約の方を優先してご案内させていただきます",
            ("無料(事前予約・当日申し込み両方可能)", True),
        ),
        ("無料（<del>要予約</del>）", "無料", ("無料", True)),
        ('無料<span style="text-decoration: line-through">要予約</span>', "無料", ("無料", True)),
        ("無料（事前申込不要）", "無料", ("無料", True)),
        ("事前申込が必要", "入場無料", ("入場無料(事前申込が必要)", True)),
        ("要予約", "入場無料です", ("入場無料です 要予約", True)),
        ("要予約", "無料。", ("無料。 要予約", True)),
        ("入場無料・全席自由・要申込・先着100名", "無料", ("無料(要申込)", True)),
        ("一般 3,000円 要予約です", "一般 3,000円", ("一般 3,000円 要予約", False)),
        ("要予約", "ノバホール窓口にてチケット取扱中", (None, None)),
    ],
)
def test_a_booking_the_list_asks_for_is_added_to_a_fee_that_says_nothing_of_booking(note, fee, expected):
    [event] = read(row(note=note), page(fee=fee))
    assert (event.fee_text, event.is_free) == expected


@pytest.mark.parametrize(
    "note",
    [
        "申込必要なし",
        "予約必要ありません",
        "無料・予約制ではありません",
        "一部要予約",
        "一部 要予約",
        "要予約（一部）",
        "ワークショップは要予約",
        "無料（ワークショップのみ要予約）",
        "観覧無料・参加者要申込",
        "出場は要申込",
        "自由席 無料 指定席 要予約",
        "学生 無料 一般 要予約",
    ],
)
def test_a_booking_that_is_denied_or_may_be_for_only_a_part_is_not_added_to_the_fee(note):
    [event] = read(row(note=note), page(fee="無料"))
    assert (event.fee_text, event.is_free) == ("無料", True)


def test_the_seats_written_before_free_do_not_hide_that_it_is_free():
    [event] = read(row(), page(fee="[全席自由]<br>無料"))
    assert event.is_free is True


@pytest.mark.parametrize(
    "fee",
    [
        "チケット購入はこちら 前売 2,000円",
        "入場無料(駐車場は有料)",
        "前売 2,000円(完売した場合、当日券なし)",
        "有料(詳細はこちら)",
        "前売 ¥2,000 チケット購入はこちら 当日 2,500円",
    ],
)
def test_a_line_that_also_states_a_price_is_kept_whole_because_the_price_would_be_lost_with_it(fee):
    [event] = read(row(), page(fee=fee))
    assert event.fee_text == fee


def test_a_fee_cell_that_only_says_where_to_buy_states_no_fee():
    [event] = read(row(), page(fee="ノバホール窓口にてチケット取扱中<br>チケット購入はこちら"))
    assert (event.fee_text, event.is_free) == (None, None)


def test_keeps_nothing_about_the_organizer_or_whom_to_call():
    detail = page(organizer="テスト協会<br>☎ 09000000000<br>山田<br>a@example.com", fee="無料<br>問合せ 029-000-0000")
    [document] = TSUKUBA_HALLS.fetch(Site({"": listing(row()), "027598": detail}))
    kept = document.body.decode()
    assert not any(contact in kept for contact in ("テスト協会", "0900", "029-", "@", "山田"))


def test_the_saved_page_does_not_change_when_only_the_rest_of_the_page_does():
    first, second = (page() + tail for tail in (b"<p>a</p>", b"<p>b</p>"))
    bodies = [TSUKUBA_HALLS.fetch(Site({"": listing(row()), "027598": html}))[0].body for html in (first, second)]
    assert bodies[0] == bodies[1]


def test_a_page_that_cannot_be_read_is_reported_and_the_others_are_kept():
    documents = TSUKUBA_HALLS.fetch(Site({"": listing(row(page="1"), row()), "027598": page()}))
    assert [document.url for document in documents] == [f"{LIST_URL}027598/"]
    assert [failure.url for failure in documents.failures] == [f"{LIST_URL}1/"]


def test_stops_asking_after_three_failures_in_a_row():
    site = Site({"": listing(*(row(page=str(number)) for number in range(1, 9)))})
    assert len(TSUKUBA_HALLS.fetch(site).failures) == 3
    assert len(site.asked) == 4


def test_a_page_without_its_table_is_an_error_so_that_the_time_and_fee_already_shown_are_not_erased():
    documents = TSUKUBA_HALLS.fetch(Site({"": listing(row()), "027598": "<p>メンテナンス中</p>".encode()}))
    assert (list(documents), len(documents.failures)) == ([], 1)


def test_a_list_without_its_table_is_an_error_so_that_no_event_is_taken_as_dropped():
    with pytest.raises(LookupError):
        TSUKUBA_HALLS.fetch(Site({"": b"<html><body><table><tr><td>x</td></tr></table></body></html>"}))


def test_hand_checked_facts_stand_above_the_halls_and_the_halls_above_the_lists():
    picks, halls, lists = (standing([s]) for s in (EVENT_PICKS_SLUG, "tsukuba-cultural-foundation", "tsukuba-calendar"))
    assert picks > halls > lists == standing([]) == 0


@pytest.mark.parametrize(
    ("venue", "other", "same"),
    [
        ("つくばカピオ ホール", "つくばカピオホール", True),
        ("ノバホール 小ホール", "ノバホール小ホール", True),
        ("ノバホール", "ノバホール", False),
        ("つくばカピオ ホール", "つくばカピオ アリーナ", False),
        ("ノバホール", "ノバホール 小ホール", False),
        ("つくばカピオ", "つくばカピオ", False),
        ("市役所 会議室", "市役所 会議室", False),
        (None, None, False),
    ],
)
def test_only_a_room_that_holds_one_event_at_a_time_tells_two_names_are_one_event(venue, other, same):
    assert is_same_room(venue, other) is same
