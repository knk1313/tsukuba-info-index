import io

import openpyxl
import pytest

from tsukuba_pipeline.adapters.moriya_facilities import parse_moriya_workbook


def workbook(header, *rows) -> bytes:
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.append(header)
    for row in rows:
        sheet.append(row)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


FACILITY_HEADER = ["№", "施設名", "郵便番号", "住所", "電話", "業務時間等", "備考"]
SPORTS_HEADER = ["№", "施設名", "郵便番号", "住所", "電話", "備考"]


def test_keeps_target_facilities_and_completes_addresses():
    body = workbook(
        FACILITY_HEADER,
        [1, "守谷市役所", "302-0198", "守谷市大柏950番地の1", "0297", "午前8時30分から", None],
        [
            2,
            "中央公民館",
            "302-0110",
            "守谷市百合ケ丘二丁目2540番地の1",
            "0297",
            "午前9時から\n午後5時まで",
            "集会と学習の施設",
        ],
    )
    [record] = parse_moriya_workbook(body, sports=False)
    assert record.name == "中央公民館"
    assert record.category_slug == "community-center"
    assert record.address == "茨城県守谷市百合ケ丘二丁目2540番地の1"
    assert record.hours_text == "午前9時から 午後5時まで"
    assert record.summary == "集会と学習の施設"
    assert record.external_key == "facility:中央公民館"


def test_a_park_listed_in_both_workbooks_is_taken_only_from_the_sports_one_so_it_has_one_page():
    row = [1, "常総運動公園", "302-0102", "守谷市野木崎4700番地", "0297"]
    assert parse_moriya_workbook(workbook(FACILITY_HEADER, [*row, None, "野木崎の施設"]), sports=False) == []
    [record] = parse_moriya_workbook(workbook(SPORTS_HEADER, [*row, None]), sports=True)
    assert record.external_key == "sports:常総運動公園"


def test_the_outdated_note_of_the_joso_sports_park_is_not_shown_as_its_fee():
    body = workbook(SPORTS_HEADER, [1, "常総運動公園", "302-0102", "野木崎4700", "0297", "休園日 月曜日午後，火曜日"])
    [record] = parse_moriya_workbook(body, sports=True)
    assert (record.fee_text, record.summary, record.closed_days_text) == (None, None, None)


@pytest.mark.parametrize("note", ["無料", "要予約", "1面2時間540円"])
def test_the_note_of_any_other_sports_facility_is_kept_even_when_it_states_no_price(note):
    [record] = parse_moriya_workbook(
        workbook(SPORTS_HEADER, [1, "北守谷野球場", "302-0105", "薬師台六丁目", "0297", note]), sports=True
    )
    assert record.fee_text == note


def test_sports_notes_are_fees_not_descriptions():
    body = workbook(SPORTS_HEADER, [1, "北守谷野球場", "302-0105", "薬師台六丁目", "0297", "1面2時間540円"])
    [record] = parse_moriya_workbook(body, sports=True)
    assert record.address == "茨城県守谷市薬師台六丁目"
    assert record.fee_text == "1面2時間540円"
    assert record.summary is None
    assert record.external_key == "sports:北守谷野球場"
