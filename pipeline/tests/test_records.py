from datetime import date, time

import pytest
from pydantic import ValidationError

from tsukuba_pipeline.records import EventRecord, Occurrence, PlaceRecord


def place(**overrides):
    data = {
        "kind": "facility",
        "external_key": "k1",
        "source_url": "https://example.com/a",
        "name": "中央図書館",
        "city_slug": "tsukuba",
        "address": "茨城県つくば市吾妻2-8",
    }
    data.update(overrides)
    return PlaceRecord(**data)


def test_blank_strings_become_null_instead_of_empty_values():
    record = place(summary="   ", fee_text="")
    assert record.summary is None
    assert record.fee_text is None


def test_rejects_unknown_fields_so_extractors_cannot_smuggle_values():
    with pytest.raises(ValidationError):
        place(phone="029-000-0000")


def test_rejects_a_location_outside_the_target_region():
    with pytest.raises(ValidationError):
        place(latitude=11641.4, longitude=-1988.43)


def test_rejects_a_latitude_without_a_longitude():
    with pytest.raises(ValidationError):
        place(latitude=36.08)


def test_rejects_unknown_amenities():
    with pytest.raises(ValidationError):
        place(amenities={"sauna": "yes"})


def test_place_requires_city_and_address_for_publication():
    assert place(address=None, city_slug=None).missing_required() == ["city_slug", "address"]
    assert place().missing_required() == []


def test_event_without_dates_is_missing_required_occurrences():
    record = EventRecord(external_key="e", source_url="https://example.com/e", name="祭り", city_slug="moriya")
    assert record.missing_required() == ["occurrences"]


def test_occurrence_cannot_end_before_it_starts():
    with pytest.raises(ValidationError):
        Occurrence(starts_on=date(2026, 12, 2), ends_on=date(2026, 12, 1))


def test_a_day_given_twice_is_kept_once_and_the_days_stand_in_the_order_they_are_saved_in():
    def on(day: int, start: time | None = None, end: time | None = None) -> Occurrence:
        return Occurrence(starts_on=date(2027, 1, day), ends_on=date(2027, 1, day), start_time=start, end_time=end)

    ten, noon = time(10, 0), time(12, 0)
    record = EventRecord(
        external_key="e",
        source_url="u",
        name="祭り",
        occurrences=[on(16), on(9), on(9, ten, noon), on(9), on(9, ten), on(9, time(9, 0))],
    )
    assert record.occurrences == [on(9, time(9, 0)), on(9, ten, noon), on(9), on(16)]
