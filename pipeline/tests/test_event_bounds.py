from datetime import date, datetime, time

from tsukuba_pipeline.db import JST, event_bounds
from tsukuba_pipeline.records import Occurrence


def on(first: date, last: date | None = None, start: time | None = None, end: time | None = None) -> Occurrence:
    return Occurrence(starts_on=first, ends_on=last or first, start_time=start, end_time=end)


NEW_YEARS_EVE = date(2026, 12, 31)


def test_a_one_day_event_whose_end_time_is_earlier_than_its_start_time_ends_on_the_next_day_as_the_site_shows_it():
    starts_at, ends_at, all_day = event_bounds([on(NEW_YEARS_EVE, start=time(23), end=time(1))])
    assert starts_at == datetime(2026, 12, 31, 23, 0, tzinfo=JST)
    assert ends_at == datetime(2027, 1, 1, 1, 0, tzinfo=JST)
    assert not all_day


def test_the_last_end_is_the_overnight_one_when_another_session_of_the_same_day_ends_before_midnight():
    evening = on(NEW_YEARS_EVE, start=time(18), end=time(21))
    overnight = on(NEW_YEARS_EVE, start=time(23), end=time(1))
    assert event_bounds([overnight, evening])[1] == datetime(2027, 1, 1, 1, 0, tzinfo=JST)


def test_the_end_time_of_an_event_over_several_days_stays_on_its_last_day_though_it_is_earlier_than_the_start_time():
    camp = on(date(2026, 12, 26), date(2026, 12, 27), start=time(13), end=time(11))
    assert event_bounds([camp])[1] == datetime(2026, 12, 27, 11, 0, tzinfo=JST)


def test_an_event_that_ends_on_its_own_day_or_has_no_end_time_keeps_that_day():
    assert event_bounds([on(NEW_YEARS_EVE, start=time(10), end=time(12))])[1] == datetime(
        2026, 12, 31, 12, 0, tzinfo=JST
    )
    assert event_bounds([on(NEW_YEARS_EVE, start=time(10))])[1] == datetime(2026, 12, 31, 23, 59, tzinfo=JST)
