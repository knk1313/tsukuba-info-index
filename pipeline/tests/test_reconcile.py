from tsukuba_pipeline.reconcile import origin_label, plan_update, review_reasons_for_new
from tsukuba_pipeline.records import EventRecord, PlaceRecord


def test_unchanged_values_produce_no_changes():
    plan = plan_update({"name": "A", "address": "x"}, {"name": "A", "address": "x"}, {})
    assert plan.unchanged
    assert not plan.important


def test_source_changes_overwrite_machine_values():
    plan = plan_update(
        {"hours_text": "9:00〜17:00"}, {"hours_text": "9:00〜18:00"}, {"hours_text": {"by": "open_data"}}
    )
    assert plan.updates == {"hours_text": "9:00〜18:00"}
    assert not plan.important


def test_human_values_are_never_overwritten_and_become_conflicts():
    plan = plan_update({"fee_text": "無料"}, {"fee_text": "500円"}, {"fee_text": {"by": "human"}})
    assert plan.updates == {}
    assert [c.field for c in plan.human_conflicts] == ["fee_text"]
    assert plan.important


def test_date_and_place_changes_are_important():
    plan = plan_update(
        {"occurrences": [{"starts_on": "2026-12-20"}]}, {"occurrences": [{"starts_on": "2026-12-27"}]}, {}
    )
    assert plan.important


def test_new_open_data_records_publish_without_review():
    record = PlaceRecord(
        kind="facility", external_key="a", source_url="u", name="図書館", city_slug="tsuchiura", address="茨城県土浦市1"
    )
    assert review_reasons_for_new(record, open_data=True) == []


def test_new_site_records_always_wait_for_review():
    record = EventRecord(external_key="e", source_url="u", name="祭り", city_slug="moriya")
    assert review_reasons_for_new(record, open_data=False) == ["missing_required", "new"]


def test_origin_labels_distinguish_open_data_site_rules_and_ai():
    assert origin_label("rule", open_data=True) == "open_data"
    assert origin_label("rule", open_data=False) == "rule"
    assert origin_label("ai", open_data=True) == "ai"


def test_an_incoming_empty_summary_never_erases_an_existing_summary():
    plan = plan_update({"summary": "作家56人が出品する美術展です。"}, {"summary": None}, {})
    assert plan.unchanged
    assert plan.updates == {}


def test_a_changed_summary_updates_the_entity_without_being_an_important_change():
    plan = plan_update({"summary": "古い概要"}, {"summary": "新しい概要"}, {})
    assert plan.updates == {"summary": "新しい概要"}
    assert not plan.important


def test_a_summary_written_by_a_human_is_kept_and_reported_as_a_conflict():
    plan = plan_update({"summary": "手で直した概要"}, {"summary": "AIの概要"}, {"summary": {"by": "human"}})
    assert plan.updates == {}
    assert [c.field for c in plan.human_conflicts] == ["summary"]


def test_an_incoming_empty_audience_list_never_erases_existing_audiences():
    plan = plan_update({"audiences": ["牛久市民"]}, {"audiences": []}, {})
    assert plan.unchanged
    assert plan.updates == {}


def test_new_audiences_replace_the_existing_ones():
    plan = plan_update({"audiences": ["牛久市民"]}, {"audiences": ["小学生"]}, {})
    assert plan.updates == {"audiences": ["小学生"]}
