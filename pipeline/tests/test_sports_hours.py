import json
import re
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tests.test_tsukuba_facilities import CHILDCARE, GYM, POOL, workbook
from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.moriya_facilities import FACILITIES_URL, MORIYA_FACILITIES, SPORTS_URL
from tsukuba_pipeline.adapters.sports_hours import (
    DATA_FILE,
    parse_sports_hours,
    with_checked_hours,
    with_hours_checked_by_name,
)
from tsukuba_pipeline.adapters.tsukuba_facilities import TSUKUBA_FACILITIES
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import PlaceRecord

CONTEXT = ExtractContext(today=date(2026, 12, 27))
CHECKED_AT = datetime(2026, 12, 27, 8, 35, tzinfo=UTC)


def entry(**overrides) -> dict:
    data = {
        "key": "gymnasium:テスト体育館",
        "checked_at": "2026-12-27T17:35:00+09:00",
        "hours_text": "9:00〜22:00",
        "official_url": "https://www.city.tsukuba.lg.jp/a.html",
        "evidence": {"hours_text": "午前9時から午後10時まで"},
    }
    data.update(overrides)
    return data


def closure(**overrides) -> dict:
    data = {
        "starts_on": "2025-08-25",
        "ends_on": "2027-01-31",
        "note": "大規模改修工事のため休館",
        "official_page": "https://www.city.moriya.ibaraki.jp/notice.html",
        "words": "2027年1月末まで",
        "checked_at": "2026-12-28T01:00:00+09:00",
    }
    data.update(overrides)
    return data


def closed_entry(**overrides) -> dict:
    evidence = {"hours_text": "午前9時から午後10時まで", "closed_days_text": "毎週月曜日"}
    return entry(closed_days_text="月曜日", evidence=evidence, closure=closure(**overrides))


def body(*entries: dict) -> bytes:
    return json.dumps({"tsukuba": list(entries)}, ensure_ascii=False).encode()


def place(**overrides) -> PlaceRecord:
    data = dict(kind="facility", external_key="gymnasium:テスト体育館", source_url="https://a.jp/", name="体育館")
    return PlaceRecord(**{**data, **overrides})


def names(city: str, kind: str) -> list[str]:
    keys = parse_sports_hours(DATA_FILE.read_bytes())[city]
    return [key.split(":", 1)[1] for key in keys if key.startswith(f"{kind}:")]


def tsukuba(file: str, kind: str, header: list, row: list, without: str | None = None) -> PlaceRecord:
    others = [[None, name, "つくば市1-1"] for name in names("tsukuba", kind) if name not in (row[1], without)]
    url = f"https://www.city.tsukuba.lg.jp/material/files/group/41/{file}"
    document = FetchResult(url=url, status=200, content_type="x", body=workbook(header, row, *others))
    [record] = [r for r in TSUKUBA_FACILITIES.extract(document, CONTEXT) if r.external_key == f"{kind}:{row[1]}"]
    return record


def moriya(row: list, without: str | None = None) -> PlaceRecord:
    header = ["№", "施設名", "郵便番号", "住所", "電話", "備考"]
    others = [[2, name, "302-0100", "本町1"] for name in names("moriya", "sports") if name not in (row[1], without)]
    document = FetchResult(url=SPORTS_URL, status=200, content_type="x", body=workbook(header, row, *others))
    [record] = [r for r in MORIYA_FACILITIES.extract(document, CONTEXT) if r.external_key == f"sports:{row[1]}"]
    return record


def moriya_facilities(*left_out: str) -> dict[str, PlaceRecord]:
    header = ["№", "施設名", "郵便番号", "住所", "電話", "業務時間等", "備考"]
    hours = "午前9時から午後7時までです 休館日 第1月曜日"
    rows = [[1, "南守谷児童センター", "302-0125", "守谷市1番地", "0297", "午前9時から", None]]
    rows += [[2, n, "302-0116", "守谷市1-1", "0297", hours, "図書の貸出し"] for n in names("moriya", "facility")]
    rows = [row for row in rows if row[1] not in left_out]
    document = FetchResult(url=FACILITIES_URL, status=200, content_type="x", body=workbook(header, *rows))
    return {record.external_key.split(":", 1)[1]: record for record in MORIYA_FACILITIES.extract(document, CONTEXT)}


def test_a_gymnasium_of_the_spreadsheet_gets_the_hours_and_closed_days_read_on_its_official_page():
    record = tsukuba(
        "gymnasium.xlsx", "gymnasium", GYM, [None, "大穂体育館", "つくば市筑穂1-10-4", "アリーナ", "", "", ""]
    )
    assert record.hours_text == "9:00〜22:00"
    assert record.closed_days_text == "第1・第3月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）"
    assert record.official_url.endswith("/18623.html")
    assert (record.summary, record.address) == ("アリーナ", "茨城県つくば市筑穂1-10-4")


def test_the_time_of_day_a_pool_is_open_replaces_the_bare_months_of_the_spreadsheet():
    record = tsukuba(
        "swimmingpoolnew.xlsx", "pool", POOL, [None, "二の宮公園", "つくば市二の宮1-15", "25m", "7・8月", "", ""]
    )
    assert record.hours_text == "7月1日〜8月31日 9:30〜11:30、13:00〜15:00、15:30〜17:30"


def test_a_place_whose_page_gives_no_hours_keeps_the_hours_of_the_spreadsheet():
    facts = parse_sports_hours(body(entry(hours_text=None, evidence={})))["tsukuba"]
    [record] = with_checked_hours([place(hours_text="通年")], facts)
    assert record.hours_text == "通年"


def test_the_pool_of_doho_park_gives_its_winter_hours_and_which_children_cannot_use_it():
    row = [None, "洞峰公園", "つくば市二の宮2-20", "50メートル", "通年", "", "県営"]
    record = tsukuba("swimmingpoolnew.xlsx", "pool", POOL, row)
    assert record.hours_text.startswith("4〜11月 9:00〜21:00、12〜3月 平日10:00〜19:00、土日祝9:00〜17:00")
    assert record.closed_days_text.startswith("第1水曜日（祝日の場合は翌週の水曜日）、12月31日、1月1日")
    assert "3歳未満" in record.conditions_text and "おむつ" in record.conditions_text


def test_doho_park_is_no_longer_called_prefectural_since_the_city_runs_it_now():
    row = [None, "洞峰公園体育館", "つくば市二の宮2-20", "アリーナ", "洞峰公園", "", "県営"]
    assert "県営" not in tsukuba("gymnasium.xlsx", "gymnasium", GYM, row).summary
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    for key in ("gymnasium:洞峰公園体育館", "pool:洞峰公園", "tennis:洞峰公園"):
        assert facts[key].summary and "県営" not in facts[key].summary


def test_the_gymnasium_of_doho_park_closes_early_on_winter_weekends():
    hours = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]["gymnasium:洞峰公園体育館"].hours_text
    assert hours == "8:30〜21:00（12〜3月の土日祝は17:00まで）"


def test_the_gymnasium_of_doho_park_states_what_an_evening_reservation_costs():
    fee = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]["gymnasium:洞峰公園体育館"].fee_text
    assert "夜間は1時間ごとに半面1,090円、全面2,180円" in fee


def test_no_summary_has_a_full_stop_inside_brackets_because_the_page_splits_it_there_into_fields():
    for checked in parse_sports_hours(DATA_FILE.read_bytes()).values():
        for key, facts in checked.items():
            assert not re.search(r"（[^）]*。[^）]*）", facts.summary or ""), key


def test_the_tennis_court_of_yukari_no_mori_follows_the_city_regulation_where_summer_is_only_july_and_august():
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]["tennis:豊里ゆかりの森テニスコート"]
    assert facts.hours_text == "9:00〜17:00（7・8月は19:00まで）"
    assert facts.closed_days_text == "月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）"


def test_a_place_that_was_not_checked_is_left_as_the_spreadsheet_has_it():
    row = [None, "あたらしい体育館", "つくば市1-1", "アリーナ", "窓口", None, None]
    record = tsukuba("gymnasium.xlsx", "gymnasium", GYM, row)
    assert (record.hours_text, record.official_url, record.verified_at) == (None, None, None)


def test_a_ball_field_in_moriya_gets_its_hours_and_keeps_its_fee():
    record = moriya([1, "北守谷野球場", "302-0105", "薬師台六丁目", "0297", "1面2時間540円"])
    assert record.hours_text == "4〜10月 8:00〜18:00、11〜3月 8:00〜16:00"
    assert record.fee_text == "1面2時間540円"


def test_a_checked_place_that_its_spreadsheet_no_longer_names_is_an_error_tried_again_each_run_so_no_place_goes_stale():
    gym = [None, "桜総合体育館", "つくば市流星台63", "アリーナ", "", "", ""]
    with pytest.raises(LookupError, match="大穂体育館") as tsukuba_error:
        tsukuba("gymnasium.xlsx", "gymnasium", GYM, gym, without="大穂体育館")
    with pytest.raises(LookupError, match="北守谷野球場") as moriya_error:
        moriya([1, "みずき野野球場", "302-0121", "みずき野", "0297", ""], without="北守谷野球場")
    for raised in (tsukuba_error, moriya_error):
        assert not isinstance(raised.value, PermanentExtractError)


def test_a_stadium_whose_own_page_is_silent_shows_the_new_year_closing_the_park_it_belongs_to_announces():
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    [stadium] = [value for key, value in facts.items() if key.startswith("ground:セキショウ")]
    assert stadium.closed_days_text.startswith("12月31日、1月1日")
    assert "1003184.html" in stadium.evidence["closed_days_text"]


def test_the_yearly_inspection_in_june_is_among_the_closed_days_of_the_wellness_park():
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    for key in ("pool:つくばウェルネスパーク", "ground:つくばウェルネスパーク"):
        assert "6月" in facts[key].closed_days_text


def test_the_joso_sports_park_shows_what_its_operator_says_now_and_not_the_old_note_of_the_city():
    note = "屋外プール（夏季のみ） 休園日 月曜日午後，火曜日"
    record = moriya([1, "常総運動公園", "302-0102", "野木崎4700", "0297", note])
    assert "休園日" not in record.fee_text
    assert record.hours_text == "9:00〜21:00（屋外施設は6〜9月のみ6:00から）"
    assert record.closed_days_text.startswith("火曜日（祝日の場合は開園")
    assert "月曜日" not in record.closed_days_text
    assert "野球場は改修工事のため2026年9月から利用休止" in record.summary
    assert "屋外プールは閉場" in record.summary


def test_the_fees_of_the_joso_sports_park_give_the_double_rate_outside_the_area_and_the_fourfold_commercial_rate():
    fee = parse_sports_hours(DATA_FILE.read_bytes())["moriya"]["sports:常総運動公園"].fee_text
    assert "プール 一般400円、小中学生120円、未就学児無料" in fee
    assert "過半数が圏域内" in fee
    assert "過半数に満たない場合は2倍" in fee
    assert "興行、営利、宣伝が目的の場合は4倍" in fee


def test_october_at_the_tennis_courts_of_moriya_is_left_to_the_city_because_its_two_pages_disagree():
    hours = parse_sports_hours(DATA_FILE.read_bytes())["moriya"]
    for key in ("sports:松ケ丘公園テニスコート", "sports:立沢公園テニスコート"):
        assert "10月は市に確認" in hours[key].hours_text


def test_the_verified_time_is_when_the_page_was_read_and_not_when_the_spreadsheet_was_taken_in():
    checked = parse_sports_hours(body(entry()))["tsukuba"]
    [record] = with_checked_hours([place()], checked)
    assert record.verified_at == CHECKED_AT


def test_hours_of_another_city_are_not_used_for_a_place_with_the_same_key():
    assert set(parse_sports_hours(DATA_FILE.read_bytes())) == {"tsuchiura", "tsukuba", "moriya", "joso", "ami"}
    assert parse_sports_hours(body(entry())).get("moriya") is None


@pytest.mark.parametrize("missing", ["key", "checked_at"])
def test_refuses_an_entry_that_cannot_be_traced(missing):
    data = entry()
    del data[missing]
    with pytest.raises(ValueError):
        parse_sports_hours(body(data))


@pytest.mark.parametrize(
    "field",
    ["name", "address", "hours_text", "closed_days_text", "summary", "reservation_text", "fee_text", "conditions_text"],
)
def test_refuses_a_fact_without_the_words_of_the_official_page(field):
    with pytest.raises(ValueError):
        parse_sports_hours(body(entry(**{field: "9:00〜17:00", "evidence": {}})))


def test_a_regulation_is_evidence_and_not_the_official_site_so_the_link_is_left_out():
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]["tennis:豊里ゆかりの森テニスコート"]
    assert facts.official_url is None
    assert "g-reiki.net" in facts.evidence["hours_text"]


def test_refuses_an_entry_with_neither_an_official_page_nor_any_evidence():
    data = entry(hours_text=None, evidence={})
    del data["official_url"]
    with pytest.raises(ValueError):
        parse_sports_hours(body(data))


def test_a_place_without_an_official_page_keeps_the_link_it_already_has():
    data = entry()
    del data["official_url"]
    [record] = with_checked_hours([place(official_url="https://a.jp/old")], parse_sports_hours(body(data))["tsukuba"])
    assert (record.hours_text, record.official_url) == ("9:00〜22:00", "https://a.jp/old")


def test_refuses_a_misspelled_field_a_repeated_key_and_a_checked_time_in_the_future():
    tomorrow = (datetime.now(UTC) + timedelta(days=1)).isoformat()
    for entries in ([entry(hour_text="9:00")], [entry(), entry()], [entry(checked_at=tomorrow)]):
        with pytest.raises(ValueError):
            parse_sports_hours(body(*entries))


def test_the_central_library_of_moriya_says_first_that_it_is_closed_for_works_and_then_its_usual_closing_days():
    library = moriya_facilities()["守谷中央図書館"]
    assert library.closed_days_text.startswith("2025年8月25日〜2027年1月31日は大規模改修工事のため休館。第1月曜日")
    assert library.hours_text == "9:00〜19:00"
    assert library.summary == "図書の貸出し"
    assert "リニューアルオープン" in library.evidence["closure"]


def test_the_public_facility_list_of_moriya_needs_only_its_own_checked_places_and_leaves_the_others_as_they_are():
    center = moriya_facilities()["南守谷児童センター"]
    assert (center.hours_text, center.closed_days_text) == ("午前9時から", None)
    assert center.verified_at is None


def test_a_checked_facility_that_the_public_facility_list_no_longer_names_is_an_error_like_a_sports_one():
    with pytest.raises(LookupError, match="守谷中央図書館"):
        moriya_facilities("守谷中央図書館")


def test_a_community_center_of_moriya_closes_two_days_less_over_the_new_year_than_the_library_room_inside_it():
    centers = moriya_facilities()
    for name in ("中央公民館", "北守谷公民館", "郷州公民館", "高野公民館"):
        assert centers[name].closed_days_text == "第2水曜日、年末年始（12月29日〜1月3日）、臨時休館日"
        assert centers[name].hours_text == "9:00〜17:00"
        assert centers[name].conditions_text.endswith("図書室は、ほかに第1月曜日と12月28日、1月4日も休み")
        assert centers[name].name == f"もりりん{name.removesuffix('公民館')}（{name}）"
        assert centers[name].external_key == f"facility:{name}"


@pytest.mark.parametrize(
    ("kind", "name", "expected"),
    [
        ("gymnasium", "谷田部総合体育館", "2026年10月1日〜2027年1月4日は空調設備設置工事のためアリーナを使用停止。"),
        ("gymnasium", "桜総合体育館", "2027年1月5日〜2027年1月30日はLED照明化工事のためアリーナ（1月7日〜30日）、"),
        ("gymnasium", "筑波総合体育館", "2027年1月1日〜2027年3月31日は空調設備設置工事のためアリーナ、"),
        ("ground", "谷田部野球場", "2026年12月1日〜2027年3月31日は照明のLED化工事のため使用停止。年末年始"),
    ],
)
def test_a_sports_facility_of_tsukuba_that_is_closed_for_weeks_or_months_says_so_before_its_usual_closing_days(
    kind, name, expected
):
    [record] = with_checked_hours(
        [place(external_key=f"{kind}:{name}")],
        {f"{kind}:{name}": parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"][f"{kind}:{name}"]},
    )
    assert record.closed_days_text.startswith(expected)
    assert "年末年始" in record.closed_days_text


def test_rooms_that_close_on_different_days_are_each_named_with_their_own_days():
    works = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]["gymnasium:桜総合体育館"].closure
    rooms = dict(re.findall(r"([^、（ため]+)（([^）]+)）", works.note))
    assert rooms == {
        "アリーナ": "1月7日〜30日",
        "柔剣道場と卓球場": "1月7日〜20日",
        "会議室": "1月5日〜30日",
        "トレーニングルーム": "1月12日〜18日",
    }


def tsukuba_place(key: str) -> PlaceRecord:
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"][key]
    [record] = with_checked_hours([place(external_key=key)], {key: facts})
    return record


def test_tennis_courts_that_all_close_for_two_days_name_them_as_closing_days_so_the_week_of_hours_stays_on_the_page():
    courts = tsukuba_place("tennis:東光台運動公園")
    assert courts.closed_days_text == "年末年始（12月28日〜1月4日）、1月18日〜19日"
    assert courts.hours_text == "9:00〜21:00"
    assert "東光台運動公園（全面）：令和９年１月18日～19日" in courts.evidence["closed_days_text"]


@pytest.mark.parametrize(
    ("park", "expected"),
    [
        (
            "筑波北部公園",
            "B1〜B4は、2027年1月25日〜29日と2月1日〜5日に補修工事のため使えない。"
            "A3とC4は、照明の故障のため17時から使えない",
        ),
        (
            "茎崎運動公園",
            "オムニ3は、2027年1月5日からコート不良のため使えない。"
            "2027年5月1日〜7月30日は、照明のLED化工事のため全面使えない",
        ),
    ],
)
def test_tennis_courts_that_close_only_in_part_or_months_from_now_say_so_apart_from_the_closing_days(park, expected):
    courts = tsukuba_place(f"tennis:{park}")
    assert courts.conditions_text == expected
    assert courts.closed_days_text == "年末年始（12月28日〜1月4日）"
    assert park in courts.evidence["conditions_text"]
    assert "https://v2.spm-cloud.com/user/tsukubashi-2/" in courts.evidence["conditions_text"]


def test_a_repair_that_ends_with_the_new_year_break_is_left_out_since_the_break_already_says_it():
    assert tsukuba_place("tennis:大池公園").conditions_text is None
    assert "オムニ5" not in tsukuba_place("tennis:茎崎運動公園").conditions_text


def test_a_closure_is_worded_with_its_two_dates_and_not_with_now_or_planned_so_it_stays_true_after_it_ends():
    closures = [
        facts.closure
        for checked in parse_sports_hours(DATA_FILE.read_bytes()).values()
        for facts in checked.values()
        if facts.closure
    ]
    assert closures
    for notice in closures:
        assert re.fullmatch(r"\d{4}年\d+月\d+日〜\d{4}年\d+月\d+日は.+(休館|使用停止)", notice.text)
        assert not re.search("現在|予定|休館中|停止中|再開", notice.text)


def test_a_closure_that_has_ended_is_still_shown_because_nothing_here_looks_at_the_date_and_the_text_is_still_true():
    facts = parse_sports_hours(body(closed_entry(starts_on="2020-01-01", ends_on="2020-02-01")))["tsukuba"]
    [record] = with_checked_hours([place()], facts)
    assert record.closed_days_text == "2020年1月1日〜2020年2月1日は大規模改修工事のため休館。月曜日"


def test_reading_a_notice_of_a_closure_does_not_make_the_hours_look_newly_verified():
    [record] = with_checked_hours([place()], parse_sports_hours(body(closed_entry()))["tsukuba"])
    assert record.verified_at == CHECKED_AT


def test_the_evidence_of_a_closure_is_the_words_of_the_notice_and_the_page_they_are_on():
    [record] = with_checked_hours([place()], parse_sports_hours(body(closed_entry()))["tsukuba"])
    assert record.evidence["closure"] == "2027年1月末まで（https://www.city.moriya.ibaraki.jp/notice.html）"


def test_refuses_a_closure_without_the_usual_closing_days_since_the_page_would_then_stop_finding_them_in_the_hours():
    with pytest.raises(ValueError, match="ふだんの休み"):
        parse_sports_hours(body(entry(closure=closure())))


@pytest.mark.parametrize("missing", ["starts_on", "ends_on", "note", "official_page", "words", "checked_at"])
def test_refuses_a_closure_that_cannot_be_traced(missing):
    data = closed_entry()
    del data["closure"][missing]
    with pytest.raises(ValueError):
        parse_sports_hours(body(data))


@pytest.mark.parametrize(
    "wrong",
    [
        {"ends_on": "2025-08-24"},
        {"official_page": "http://www.city.moriya.ibaraki.jp/notice.html"},
        {"words": ""},
        {"note": ""},
        {"checked_at": "2026-12-28T01:00:00"},
        {"checked_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
    ],
)
def test_refuses_a_closure_that_ends_before_it_starts_or_has_no_secure_page_words_or_real_time_of_checking(wrong):
    with pytest.raises(ValueError):
        parse_sports_hours(body(closed_entry(**wrong)))


def test_every_entry_points_to_its_city_or_its_known_operator_and_names_a_place_the_way_the_spreadsheets_do():
    hosts = {"tsukuba": "www.city.tsukuba.lg.jp", "moriya": "www.city.moriya.ibaraki.jp"}
    operators = {
        "sports:常総運動公園": "www.joso-sportspark.com",
        "childcare:すぎのこクラブ": "shimana-suginoko.com",
        "childcare:かつらぎクラブ": "katsuragi.or.jp",
        "childcare:ままとーんつどいの広場": "www.mamatone.org",
        "childcare:こどもの森広場": "www.t-kodomori.jp",
        "childcare:チェリークラブ": "sakura-gakuen.ed.jp",
        "childcare:花畑ひろば": "www.hanabatake.jp",
        "gymnasium:洞峰公園体育館": "www.doho-park.com",
        "pool:洞峰公園": "www.doho-park.com",
        "tennis:洞峰公園": "www.doho-park.com",
    }
    prefixes = {
        "tsukuba": r"(gymnasium|tennis|ground|pool|childcare|jidokan):\S+",
        "moriya": r"(sports|facility):\S+",
    }
    for city in hosts:
        for key, facts in parse_sports_hours(DATA_FILE.read_bytes())[city].items():
            assert re.fullmatch(prefixes[city], key)
            if facts.closure:
                assert urlsplit(facts.closure.official_page).hostname == operators.get(key, hosts[city])
            if facts.official_url is None:
                continue
            assert urlsplit(facts.official_url).hostname == operators.get(key, hosts[city])


def childcare(*rows: list[str]) -> dict[str, PlaceRecord]:
    url = "https://www.city.tsukuba.lg.jp/material/files/group/65/chiikikosodateshiennkyotennR80601.xlsx"
    document = FetchResult(url=url, status=200, content_type="x", body=workbook(CHILDCARE, *rows))
    return {record.name: record for record in TSUKUBA_FACILITIES.extract(document, CONTEXT)}


def base(name: str) -> list[str]:
    return [
        "1",
        "地域子育て支援拠点",
        name,
        "月曜日～金曜日",
        "9:30～12:00",
        "つくば市1-1",
        None,
        None,
        "140.1",
        "36.1",
    ]


WITH_HOURS = ("こどもの森広場", "子育て総合支援センター")


def test_a_childcare_support_base_gets_the_closing_days_its_own_page_gives_and_the_others_stay_as_listed():
    bases = childcare(*(base(name) for name in (*names("tsukuba", "childcare"), "つなぐ")))
    assert bases["子育て総合支援センター"].closed_days_text == "祝日、年末年始（12月29日〜1月3日）"
    assert bases["すぎのこクラブ"].closed_days_text == (
        "2026年12月26日〜2027年1月3日は年末年始のため休館。土曜日、日曜日"
    )
    assert bases["かつらぎクラブ"].closed_days_text == "土曜日、日曜日、年末年始（12月29日〜1月4日）"
    assert bases["ままとーんつどいの広場"].closed_days_text == "祝日"
    assert bases["こどもの森広場"].closed_days_text == "土曜日、日曜日、祝日、園が指定した日"
    assert bases["こどもの森広場"].hours_text == "月曜日〜金曜日 9:30〜12:00、13:30〜16:00"
    listed = {record.hours_text for name, record in bases.items() if name not in WITH_HOURS}
    assert listed == {"月曜日〜金曜日 9:30〜12:00"}
    assert (bases["つなぐ"].closed_days_text, bases["つなぐ"].verified_at) == (None, None)


def test_the_childcare_center_of_tsukuba_opens_for_fewer_hours_on_sundays_when_only_its_playroom_is_open():
    center = childcare(*(base(name) for name in names("tsukuba", "childcare")))["子育て総合支援センター"]
    assert center.hours_text == "月〜土曜日 8:30〜17:00、日曜日 9:00〜16:00"
    assert "つどいの場は9:00〜16:00" in center.conditions_text
    assert "日曜日は、つどいの場だけ使える" in center.conditions_text


def test_a_childcare_support_base_that_takes_bookings_says_how_and_still_says_who_may_use_it():
    bases = childcare(*(base(name) for name in names("tsukuba", "childcare")))
    assert bases["チェリークラブ"].reservation_text == "自由に遊ぶ時間は当日に電話で予約。イベントも予約制"
    assert bases["花畑ひろば"].reservation_text == "予約サイトか電話で予約。空きがあれば当日も使える"
    assert bases["こどもの森広場"].reservation_text == "翌月分の予約は、毎月25日からネットで受け付ける"
    for name in ("チェリークラブ", "花畑ひろば", "こどもの森広場"):
        assert bases[name].conditions_text == "つくば市に住む0歳〜就学前の子と保護者、妊娠中の人"


def test_a_new_year_closing_without_dates_is_left_only_where_works_close_the_place_until_after_the_new_year():
    undated = {
        (city, key)
        for city, checked in parse_sports_hours(DATA_FILE.read_bytes()).items()
        for key, facts in checked.items()
        if re.search("年末年始(?!（12月)", facts.closed_days_text or "")
    }
    assert undated == {
        ("tsuchiura", "上高津貝塚ふるさと歴史の広場（考古資料館）"),
        ("moriya", "facility:守谷中央図書館"),
    }


@pytest.mark.parametrize(
    ("key", "address", "outdated"),
    [
        ("tennis:さくら運動公園", "茨城県つくば市流星台63", "茨城県つくば市金田1603"),
        ("ground:さくら運動公園", "茨城県つくば市流星台63", "茨城県つくば市金田1603"),
        ("ground:谷田部多目的広場", "茨城県つくば市谷田部5665", "茨城県つくば市谷田部5210"),
        ("tennis:小貝川スポーツ公園", "茨城県つくば市高良田455-1", None),
    ],
)
def test_an_address_read_on_the_page_of_the_place_replaces_the_one_of_the_spreadsheet(key, address, outdated):
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"][key]
    [record] = with_checked_hours([place(external_key=key, address=outdated)], {key: facts})
    assert (record.address, record.external_key) == (address, key)


@pytest.mark.parametrize("park", ["さくら公園", "台山公園"])
def test_a_court_resurfaced_since_the_spreadsheet_shows_its_surface_and_no_lights_since_its_page_is_silent_on_them(
    park,
):
    assert tsukuba_facts(f"tennis:{park}").summary == "コート：人工芝。面数：2面"


@pytest.mark.parametrize("key", ["gymnasium:洞峰公園体育館", "tennis:洞峰公園"])
def test_the_online_booking_of_doho_park_starts_a_day_after_its_desk(key):
    text = tsukuba_facts(key).reservation_text
    assert "28日前の8:30から公園の窓口、その翌日の0:00からつくば市体育施設WEB予約サービス（登録が必要）" in text


def test_a_link_the_spreadsheet_misspells_is_replaced_by_the_one_the_city_lists():
    assert tsukuba_facts("jidokan:吾妻西児童館").official_url.endswith("/jidoukan/azumanishi/index.html")


def test_the_tennis_court_of_tatsuzawa_park_shows_the_same_fee_as_matsugaoka_and_not_the_old_note():
    court = checked("moriya", "sports:立沢公園テニスコート")
    assert court.fee_text == "1時間 市内の人320円、市外の人540円"


@pytest.mark.parametrize(
    ("city", "key", "name"),
    [
        ("tsuchiura", "川口運動公園（野球場）", "J:COMスタジアム土浦（川口運動公園野球場）"),
        ("tsuchiura", "川口運動公園（陸上競技場）", "J:COMフィールド土浦（川口運動公園陸上競技場）"),
        ("tsuchiura", "神立公園野球場", "田中冷設神立野球場（神立公園野球場）"),
        ("tsuchiura", "新治運動公園（野球場）", "雅電設ファミリー球場新治（新治運動公園野球場）"),
        (
            "tsuchiura",
            "新治運動公園（多目的グラウンド）",
            "つくば電気通信新治グラウンド（新治運動公園多目的グラウンド）",
        ),
        ("tsuchiura", "水郷プール", "H-NACヒューナックアクアパーク水郷（水郷プール）"),
        ("tsuchiura", "市民会館", "クラフトシビックホール土浦（土浦市民会館）"),
        ("joso", "石下総合体育館", "LIXIL石下総合体育館"),
        ("joso", "図書館", "常総市立図書館"),
        ("joso", "地域交流センター", "地域交流センター（豊田城）"),
        ("ami", "あみ子育て支援センター", "まつうらわくわくパークあみ（あみ子育て支援センター）"),
    ],
)
def test_a_place_shows_the_name_on_its_sign_with_the_old_one_and_keeps_its_key_so_its_page_stays_where_it_is(
    city, key, name
):
    facts = parse_sports_hours(DATA_FILE.read_bytes())[city][key]
    [record] = with_hours_checked_by_name([place(external_key="0001", name=key)], {key: facts})
    assert (record.name, record.external_key) == (name, "0001")


def test_the_exchange_center_of_joso_says_that_its_fee_is_waived_until_the_end_of_march():
    assert checked("joso", "地域交流センター").fee_text == "一般400円、小中学生200円。2027年3月31日までは無料"


def test_the_sports_park_of_ishige_links_the_top_page_and_says_which_field_closes_in_winter():
    park = checked("joso", "石下総合運動公園")
    assert park.official_url == "https://www.city.joso.lg.jp/"
    assert park.conditions_text == "石下多目的広場は、グラウンドの状態が悪いため12月中旬〜3月中旬は使えない"


def test_the_community_center_of_yoshiwara_forbids_eating_though_the_list_marks_it_allowed():
    center = checked("ami", "阿見町立吉原交流センター")
    assert center.amenities == {"food_allowed": "no"}
    assert center.hours_text == "9:00〜19:00（夜間の利用がある日は21:00まで）"
    assert center.conditions_text == "館内は原則飲食禁止（水分補給はできる。館長の許可があれば食事もできる）"


def test_an_amenity_of_the_list_that_was_not_checked_stays_beside_the_checked_one():
    facts = parse_sports_hours(DATA_FILE.read_bytes())["ami"]["阿見町立吉原交流センター"]
    listed = place(external_key="1", amenities={"food_allowed": "yes", "parking": "yes"})
    [record] = with_checked_hours([listed], {"1": facts})
    assert record.amenities == {"food_allowed": "no", "parking": "yes"}


def test_refuses_an_amenity_without_the_words_of_the_official_page():
    with pytest.raises(ValueError, match="food_allowed"):
        parse_sports_hours(body(entry(amenities={"food_allowed": "no"})))


def test_the_library_of_ami_has_one_line_of_hours_for_each_part_of_the_week():
    library = checked("ami", "阿見町立図書館")
    assert library.hours_text == "火〜金曜日 9:00〜19:00、土・日曜日と祝日 9:00〜17:00"
    assert library.closed_days_text == "月曜日、館内整理日、12月28日、年末年始（12月29日〜1月3日）、特別整理期間"


@pytest.mark.parametrize(
    ("park", "hours"),
    [
        ("大池公園", "8:30〜17:00"),
        ("大崎公園", "8:30〜17:00"),
        ("小貝川スポーツ公園", "8:30〜17:00"),
        ("手代木公園", "8:30〜17:00"),
        ("桜南スポーツ公園", "8:30〜17:00"),
        ("羽成公園", "8:30〜17:00"),
        ("さくら運動公園", "8:30〜21:00"),
    ],
)
def test_a_ball_field_opens_at_half_past_eight_since_its_page_dropped_sunrise_on_2026_12_28(park, hours):
    facts = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"][f"ground:{park}"]
    assert facts.hours_text == hours
    assert "午前8時30分" in facts.evidence["hours_text"]


def checked(city: str, key: str) -> PlaceRecord:
    facts = parse_sports_hours(DATA_FILE.read_bytes())[city][key]
    [record] = with_checked_hours([place(external_key=key, hours_text="09:00〜22:00。12/24～1/4は休館")], {key: facts})
    return record


@pytest.mark.parametrize(
    ("name", "hours"),
    [
        ("水海道総合体育館", "9:00〜22:00"),
        ("石下総合体育館", "9:00〜22:00"),
        ("石下テニスコート", "9:00〜22:00"),
        ("吉野サン・ビレッジ テニスコート", "9:00〜22:00"),
        ("吉野サン・ビレッジ テニス練習場", "9:00〜22:00"),
        ("きぬテニスコート", "9:00〜22:00（コート3・4は17:00まで）"),
        ("天満運動場", "9:00〜17:00"),
    ],
)
def test_the_sports_places_of_joso_drop_the_old_new_year_dates_the_list_of_2019_has_among_the_hours(name, hours):
    record = checked("joso", name)
    assert record.hours_text == hours
    assert record.closed_days_text == "月曜日（祝日の場合は翌日）、年末年始（12月28日〜1月4日）"


def test_the_pool_of_joso_stays_closed_after_the_new_year_until_its_water_is_changed():
    pool = checked("joso", "きぬ温水プール")
    assert pool.closed_days_text == (
        "2026年12月28日〜2027年1月18日は年末年始と水抜き清掃のため休館。"
        "月曜日（祝日の場合は翌日）、年末年始（12月28日〜1月4日）"
    )
    assert pool.hours_text == "9:00〜20:30（最終受付は20:00）"
    assert "１月18日（月）まで休館" in pool.evidence["closure"]


def test_the_library_of_joso_opens_in_the_afternoon_on_the_first_day_of_the_year():
    library = checked("joso", "図書館")
    assert library.closed_days_text.startswith("月曜日（祝日の場合は翌日）、年末年始（12月28日〜1月4日）")
    assert library.hours_text.startswith("火・水・金曜日 9:00〜19:00（2027年1月5日は13:00から）、木曜日 13:00〜19:00")


def test_the_exchange_center_of_joso_closes_on_the_saturday_of_the_coming_of_age_ceremony():
    center = checked("joso", "地域交流センター")
    assert center.closed_days_text == "月曜日（祝日の場合は次の平日）、年末年始（12月28日〜1月4日）、1月9日"
    assert "２０２７はたちのつどい" in center.evidence["closed_days_text"]


def test_a_community_center_of_ami_closed_for_works_says_so_though_its_own_page_does_not():
    center = checked("ami", "阿見町立君原公民館")
    assert center.closed_days_text.startswith("2026年7月1日〜2027年3月31日は大規模改修工事のため休館。月曜日")
    assert "変更となる場合" in center.evidence["closure"]


@pytest.mark.parametrize(
    ("name", "hours"),
    [
        ("ポプラ児童館", "8:30〜17:00"),
        ("都和児童館", "8:30〜17:00"),
        ("新治児童館", "8:30〜17:00"),
        ("子育て交流サロン「のぞみ」", "9:00〜16:00"),
        ("子育て交流サロン「わらべ」", "9:00〜16:00"),
    ],
)
def test_the_places_for_children_in_tsuchiura_have_hours_and_a_dated_new_year_closing(name, hours):
    record = checked("tsuchiura", name)
    assert record.hours_text == hours
    assert record.closed_days_text == "日曜日、祝日、年末年始（12月29日〜1月3日）"


def test_the_culture_hall_of_moriya_is_wholly_closed_every_third_monday_since_its_desk_stopped_opening_on_it():
    hall = checked("moriya", "facility:文化会館")
    assert hall.closed_days_text == "第3月曜日、年末年始（12月29日〜1月3日）"
    assert "窓口は平日9:00〜16:00" in hall.hours_text


def test_the_hours_of_a_park_whose_page_covers_only_its_lawn_say_they_are_for_the_lawn():
    park = checked("moriya", "sports:大利根運動公園")
    assert park.hours_text == "芝生広場 4〜10月 8:00〜18:00、11〜3月 8:00〜16:00"
    assert park.closed_days_text == "年末年始（12月28日〜1月4日）"
    assert park.official_url is None


def booking(**overrides) -> dict:
    data = {
        "checked_at": "2026-12-28T20:03:00+09:00",
        "fee_text": "アリーナ1時間410円",
        "reservation_rule": "28日前から窓口で予約",
        "evidence": {"fee_text": "アリーナ 410円", "reservation_text": "窓口予約は利用日の28日前"},
    }
    data.update(overrides)
    return {name: value for name, value in data.items() if value is not None}


def booked(record: PlaceRecord, **overrides) -> PlaceRecord:
    [merged] = with_checked_hours([record], parse_sports_hours(body(entry(booking=booking(**overrides))))["tsukuba"])
    return merged


def tsukuba_facts(key: str):
    return parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"][key]


def test_the_booking_rule_follows_the_desk_named_in_the_spreadsheet_so_the_place_to_apply_is_not_lost():
    record = booked(place(reservation_text="申込先：桜総合体育館"))
    assert record.reservation_text == "申込先：桜総合体育館。28日前から窓口で予約"
    assert record.fee_text == "アリーナ1時間410円"


def test_an_older_remark_on_booking_in_the_spreadsheet_gives_way_to_the_rule_so_the_two_never_contradict_each_other():
    record = booked(place(reservation_text="申込先：昆虫館。ネット予約は不可"))
    assert record.reservation_text == "申込先：昆虫館。28日前から窓口で予約"
    assert booked(place(reservation_text="要予約")).reservation_text == "28日前から窓口で予約"


def test_the_booking_rule_stands_alone_when_the_spreadsheet_names_no_desk():
    assert booked(place()).reservation_text == "28日前から窓口で予約"


def test_a_place_used_without_booking_does_not_show_a_desk_to_apply_to():
    facts = dict(reservation_rule=None, reservation_text="予約なしで使える", fee_text=None, is_free=True)
    evidence = {"reservation_text": "御予約無しで", "is_free": "無料開放施設"}
    record = booked(place(reservation_text="申込先：谷田部総合体育館"), **facts, evidence=evidence)
    assert (record.reservation_text, record.is_free, record.fee_text) == ("予約なしで使える", True, None)


def test_a_booking_without_a_fee_or_a_way_to_book_leaves_what_the_spreadsheet_says():
    record = booked(
        place(reservation_text="申込先：窓口", is_free=True), reservation_rule=None, evidence={"fee_text": "410円"}
    )
    assert (record.reservation_text, record.is_free) == ("申込先：窓口", True)


def test_reading_the_fee_does_not_make_the_hours_look_newly_verified():
    assert booked(place()).verified_at == CHECKED_AT


def test_the_words_the_fee_and_the_booking_were_read_from_are_kept_beside_those_of_the_hours():
    assert booked(place()).evidence == {
        "hours_text": "午前9時から午後10時まで",
        "fee_text": "アリーナ 410円",
        "reservation_text": "窓口予約は利用日の28日前",
    }


@pytest.mark.parametrize(
    "wrong",
    [
        {"evidence": {"reservation_text": "窓口予約は利用日の28日前"}},
        {"evidence": {"fee_text": "アリーナ 410円"}},
        {"evidence": {"fee_text": "", "reservation_text": "窓口予約は利用日の28日前"}},
        {"fee_text": None, "is_free": True},
        {"evidence": {"fee_text": "410円", "reservation_text": "28日前", "hours_text": "午前9時から"}},
        {"fee_text": None, "reservation_rule": None, "evidence": {}},
        {"reservation_text": "予約なしで使える"},
        {"is_free": True, "evidence": {"fee_text": "410円", "is_free": "無料", "reservation_text": "28日前"}},
        {"checked_at": None},
        {"checked_at": "2026-12-28T20:03:00"},
        {"checked_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        {"reservation_url": "https://a.jp/"},
    ],
)
def test_refuses_a_booking_without_the_words_or_the_real_time_or_with_two_answers_to_one_question(wrong):
    with pytest.raises(ValueError):
        parse_sports_hours(body(entry(booking=booking(**wrong))))


@pytest.mark.parametrize("field", ["fee_text", "reservation_text"])
def test_refuses_a_booking_that_would_silently_replace_what_the_same_entry_already_says(field):
    evidence = {"hours_text": "午前9時から午後10時まで", field: "前の語句"}
    with pytest.raises(ValueError, match="2か所"):
        parse_sports_hours(body(entry(**{field: "前の値"}, evidence=evidence, booking=booking())))


@pytest.mark.parametrize(
    ("key", "fee"),
    [
        ("gymnasium:桜総合体育館", "アリーナ1時間 全面830円、半面410円"),
        ("gymnasium:豊里体育館", "アリーナ1時間410円"),
        ("tennis:かつらぎ公園", "1面2時間530円"),
        ("tennis:筑波北部公園", "1面2時間530円、照明30分220円"),
        ("tennis:谷田部テニスコート", "1面2時間530円、照明30分210円"),
        ("ground:谷田部野球場", "2時間30分1,600円、照明30分1,060円"),
        ("ground:高崎サッカー場", "2時間1,570円"),
        ("pool:二の宮公園", "2時間 一般220円、中学生以下110円"),
    ],
)
def test_a_sports_facility_of_tsukuba_starts_its_fee_with_what_most_people_pay_for(key, fee):
    assert tsukuba_facts(key).booking.fee_text.startswith(fee)


def test_the_arena_fees_say_they_are_for_amateur_sport_without_an_entrance_fee_since_the_city_charges_others_more():
    arenas = [
        facts.booking.fee_text
        for key, facts in parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"].items()
        if facts.booking and "アリーナ" in (facts.booking.fee_text or "")
    ]
    assert len(arenas) == 7
    assert all(fee.endswith("アマチュアのスポーツで入場料を取らない場合の額") for fee in arenas)


def test_only_a_place_the_city_opens_for_free_is_marked_free():
    checked = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    free = {key for key, facts in checked.items() if facts.booking and facts.booking.is_free}
    assert free == {"ground:あしび野多目的広場", "ground:谷田部多目的広場", "ground:花畑近隣公園"}
    assert not any(facts.booking and facts.booking.is_free is False for facts in checked.values())


def test_what_the_pages_of_the_city_disagree_on_or_leave_out_is_not_written():
    checked = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    assert not any(
        "会議室" in facts.booking.fee_text for facts in checked.values() if facts.booking and facts.booking.fee_text
    )
    assert "2時間" not in checked["ground:豊里多目的広場"].booking.fee_text
    assert checked["ground:東光台運動公園"].booking.reservation_rule is None
    assert (
        "日前"
        not in checked["ground:セキショウ・チャレンジスタジアム(フットボールスタジアムつくば)"].booking.reservation_rule
    )


def test_a_field_booked_outside_the_online_service_says_so_since_a_team_without_the_paper_or_a_booking_is_turned_away():
    assert tsukuba_facts("ground:花畑近隣公園").booking.reservation_rule == "10日前までに公園使用申請書を提出"
    assert tsukuba_facts("ground:つくばウェルネスパーク").booking.reservation_rule == "スポーツフィールドは事前に予約"


def test_no_ball_field_shows_a_fee_for_the_sunrise_slot_that_only_the_older_fee_page_still_lists():
    for key, facts in parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"].items():
        if key.startswith("ground:") and facts.booking and facts.booking.fee_text:
            assert not re.search("日の出|早朝", facts.booking.fee_text), key


def test_the_tennis_court_of_yukari_no_mori_shows_no_fee_while_the_regulation_and_the_fee_page_give_different_amounts():
    facts = tsukuba_facts("tennis:豊里ゆかりの森テニスコート")
    assert (facts.fee_text, facts.booking) == (None, None)


def test_a_field_in_a_park_is_said_to_be_bookable_online_only_when_the_service_lists_that_field():
    parks = (
        "大池公園",
        "大崎公園",
        "小貝川スポーツ公園",
        "手代木公園",
        "桜南スポーツ公園",
        "羽成公園",
        "さくら運動公園",
        "茎崎運動公園",
    )
    for park in parks:
        assert f"「{park} / 野球場」" in tsukuba_facts(f"ground:{park}").booking.evidence["reservation_text"]


def test_the_booking_service_is_called_by_its_name_since_september_2026_and_not_by_the_one_the_park_pages_still_give():
    checked = parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"]
    rules = [
        facts.booking.reservation_rule for facts in checked.values() if facts.booking and facts.booking.reservation_rule
    ]
    online = [rule for rule in rules if "web" in rule or "システム" in rule]
    assert len(online) == len(rules) - 2
    for rule in online:
        assert "つくば市体育施設web予約サービス（要登録）" in rule
        assert "公共施設予約システム" not in rule


def test_every_booking_names_the_page_its_words_are_on():
    for facts in parse_sports_hours(DATA_FILE.read_bytes())["tsukuba"].values():
        for words in facts.booking.evidence.values() if facts.booking else ():
            assert "https://www.city.tsukuba.lg.jp/" in words or "https://tsukuba-wp.com/" in words
