import json
import re
from datetime import UTC, date, datetime, timedelta
from urllib.parse import urlsplit

import pytest

from tests.test_tsukuba_facilities import GYM, POOL, workbook
from tsukuba_pipeline.adapters.base import ExtractContext, PermanentExtractError
from tsukuba_pipeline.adapters.moriya_facilities import MORIYA_FACILITIES, SPORTS_URL
from tsukuba_pipeline.adapters.sports_hours import DATA_FILE, parse_sports_hours, with_checked_hours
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
    assert set(parse_sports_hours(DATA_FILE.read_bytes())) == {"tsukuba", "moriya"}
    assert parse_sports_hours(body(entry())).get("moriya") is None


@pytest.mark.parametrize("missing", ["key", "checked_at"])
def test_refuses_an_entry_that_cannot_be_traced(missing):
    data = entry()
    del data[missing]
    with pytest.raises(ValueError):
        parse_sports_hours(body(data))


@pytest.mark.parametrize(
    "field", ["hours_text", "closed_days_text", "summary", "reservation_text", "fee_text", "conditions_text"]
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


def test_every_entry_points_to_its_city_or_its_known_operator_and_names_a_place_the_way_the_spreadsheets_do():
    hosts = {"tsukuba": "www.city.tsukuba.lg.jp", "moriya": "www.city.moriya.ibaraki.jp"}
    operators = {
        "sports:常総運動公園": "www.joso-sportspark.com",
        "gymnasium:洞峰公園体育館": "www.doho-park.com",
        "pool:洞峰公園": "www.doho-park.com",
        "tennis:洞峰公園": "www.doho-park.com",
    }
    prefixes = {"tsukuba": r"(gymnasium|tennis|ground|pool):\S+", "moriya": r"sports:\S+"}
    for city, checked in parse_sports_hours(DATA_FILE.read_bytes()).items():
        for key, facts in checked.items():
            assert re.fullmatch(prefixes[city], key)
            if facts.official_url is None:
                continue
            assert urlsplit(facts.official_url).hostname == operators.get(key, hosts[city])
