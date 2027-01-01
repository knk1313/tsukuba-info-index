from datetime import date
from types import SimpleNamespace

import pytest

from tests.test_extract_ai import event_page, nothing
from tsukuba_pipeline.adapters.ai_events import AIEventAdapter
from tsukuba_pipeline.adapters.base import ExtractContext
from tsukuba_pipeline.extract_ai import (
    AIBudget,
    AIOccurrence,
    BudgetExceeded,
    ClaudePageModel,
    EvidencedText,
    ExtractionFailed,
    RefusedError,
    call_cost,
)
from tsukuba_pipeline.http import FetchResult
from tsukuba_pipeline.records import EventRecord, Occurrence
from tsukuba_pipeline.registry import build_adapters
from tsukuba_pipeline.summarize import (
    SUMMARY_MODEL,
    SUMMARY_PROMPT_VERSION,
    SYSTEM_PROMPT,
    ClaudeSummaryModel,
    EventSummary,
    SummarySentence,
    attach_summary,
    verify_summary,
)

NAME = "第31回うしく現代美術展"
LONG_NAME = "全国芸術文化振興会主催第三十一回牛久現代美術展覧会特別実行委員会"
INTRO = (
    "1995年から、作家と市と市民が共同で開いている美術展です。"
    "今年のテーマは「次の地平へ」で、牛久市ゆかりの作家56人が出品します。"
)
DATE_LINE = "日時 令和8年12月20日（日曜日）午前10時から午後4時30分"
PAGE = "\n".join(
    [
        NAME,
        INTRO,
        DATE_LINE,
        "会場 牛久市中央生涯学習センター",
        "参加費 無料",
        "対象 どなたでも",
        f"{LONG_NAME}が運営します。",
    ]
)
GOOD_EVIDENCE = "牛久市ゆかりの作家56人が出品します"
GOOD_TEXT = "牛久市ゆかりの作家56人が作品を出す美術展で、今回が31回目です。"


def sentence(text: str, evidence: str = GOOD_EVIDENCE) -> SummarySentence:
    return SummarySentence(text=text, evidence=evidence)


def summary_of(*texts: str, audiences: list[EvidencedText] | None = None) -> EventSummary:
    return EventSummary(sentences=[sentence(text) for text in texts], audiences=audiences or [])


def verified(*texts: str, names: tuple[str, ...] = (NAME,), audiences: list[EvidencedText] | None = None):
    return verify_summary(summary_of(*texts, audiences=audiences), PAGE, names)


def record(**overrides) -> EventRecord:
    data = dict(
        external_key="https://a.example/e/1.html",
        source_url="https://a.example/e/1.html",
        name=NAME,
        city_slug="ushiku",
        occurrences=[Occurrence(starts_on=date(2026, 12, 20), ends_on=date(2026, 12, 20))],
        venue_name="牛久市中央生涯学習センター",
        fee_text="無料",
        is_free=True,
    )
    data.update(overrides)
    return EventRecord(**data)


def test_grounded_sentences_are_joined_into_the_summary_with_their_evidence():
    second = "作家と市、市民が共同で運営する形で、1995年から続いています。"
    result = verified(GOOD_TEXT, second)
    assert result.text == GOOD_TEXT + second
    assert result.flags == []
    assert result.evidence == f"{GOOD_EVIDENCE} / {GOOD_EVIDENCE}"


def test_a_summary_without_sentences_is_empty_and_raises_no_flag():
    result = verified()
    assert (result.text, result.flags) == (None, [])


def test_one_sentence_whose_evidence_is_not_on_the_page_rejects_the_whole_summary():
    ungrounded = SummarySentence(text="作家が出品します。", evidence="作家が500人出品します")
    summary = EventSummary(sentences=[sentence("作家が出品します。"), ungrounded], audiences=[])
    result = verify_summary(summary, PAGE, (NAME,))
    assert result.text is None
    assert "summary_rejected:evidence" in result.flags


def test_evidence_matches_across_full_width_and_whitespace_differences():
    summary = EventSummary(
        sentences=[SummarySentence(text="作家が出品します。", evidence="牛久市ゆかりの 作家５６人が出品します")],
        audiences=[],
    )
    assert verify_summary(summary, PAGE, (NAME,)).text == "作家が出品します。"


def test_a_number_that_is_not_on_the_page_rejects_the_summary():
    result = verified("作家が60人出品します。")
    assert result.text is None
    assert "summary_rejected:number" in result.flags


def test_numbers_that_are_on_the_page_pass_in_full_width_form_too():
    assert verified("作家が５６人出品します。").text == "作家が５６人出品します。"


def test_a_sentence_sharing_a_long_run_of_characters_with_the_page_passes_since_a_summary_overlaps_anyway():
    result = verified(INTRO[:40])
    assert result.text == INTRO[:40]
    assert not any(flag.startswith("summary_rejected:") for flag in result.flags)


@pytest.mark.parametrize(
    "text",
    [
        "ぜひ足を運んでください。",
        "作品を楽しめます。",
        "多彩な作品が並びます。",
        "会場が賑わいます。",
        "単なる展示ではなく、交流の場です。",
        "展示を行います。",
        "展示を実施します。",
        "作品を見ることができます。",
        "作家が出品するでしょう。",
        "作品が並ぶと思われます。",
        "作品が並ぶようです。",
        "あ" * 101 + "。",
        "作品、絵画、立体、写真、映像が並びます。",
        "**作品**が並びます。",
        "現代美術展覧会実行委員会事務局が運営します。",
    ],
    ids=[
        "invitation",
        "evaluation",
        "vague adjective",
        "figurative verb",
        "unneeded negation",
        "do-verb",
        "implement-verb",
        "can-do phrase",
        "guess ending",
        "hearsay ending",
        "apparent ending",
        "over 100 characters",
        "more than three commas",
        "markup",
        "seven kanji in a row",
    ],
)
def test_style_violations_reject_the_summary(text):
    result = verified(text)
    assert result.text is None
    assert "summary_rejected:style" in result.flags


def test_a_run_of_seven_kanji_inside_a_known_name_is_not_a_style_violation():
    name = "現代美術展覧会実行委員会事務局"
    assert verified(f"{name}が運営します。", names=(NAME, name)).text == f"{name}が運営します。"


def test_audiences_keep_only_values_written_on_the_page():
    result = verified(
        "作家が出品します。",
        audiences=[
            EvidencedText(value="どなたでも", evidence="対象 どなたでも"),
            EvidencedText(value="小学生", evidence="対象 小学生"),
            EvidencedText(value="親子", evidence=None),
        ],
    )
    assert result.audiences == ["どなたでも"]
    assert "evidence_mismatch:audiences" in result.flags


def test_audiences_survive_when_the_summary_is_rejected():
    audiences = [EvidencedText(value="どなたでも", evidence="対象 どなたでも")]
    result = verified("ぜひ足を運んでください。", audiences=audiences)
    assert (result.text, result.audiences) == (None, ["どなたでも"])


def kept_audience(value: str, words: str) -> bool:
    page = PAGE.replace("対象 どなたでも", words)
    summary = summary_of(audiences=[EvidencedText(value=value, evidence=words)])
    return verify_summary(summary, page, (NAME,)).audiences == [value]


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ("未就学児", "未就学児も入場できます"),
        ("未就学児", "未就学児もご参加いただけます"),
        ("未就学児", "※未就学児入場可"),
        ("未就学児", "未就学児は膝の上なら無料です"),
        ("未就学児", "未就学児のご入場はご遠慮ください"),
        ("未就学児", "未就学児の入場はできません"),
        ("未就学児", "※未就学児は、必ず保護者の方が同伴してください"),
        ("未就学児", "対象外:未就学児"),
        ("未就学児", "未就学児は対象外です"),
        ("未就学児(無料)", "未就学児は無料"),
        ("未就学児", "参加費 未就学児は無料"),
        ("小学生以下", "小学生以下無料"),
        ("小学生以下", "小学生以下0円"),
        ("小学生以下", "小学生以下は入場料無料(対象:どなたでも)"),
        ("65歳以上", "65歳以上は割引対象"),
        ("市民", "市民は無料"),
        ("小学3年生以下", "小学3年生以下は保護者の同伴が必要です"),
    ],
)
def test_a_note_on_who_may_come_in_or_who_pays_is_not_who_the_event_is_for(value, words):
    assert not kept_audience(value, words)


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ("三世代", "三世代でお楽しみいただけます"),
        ("親子", "親子でお楽しみください"),
        ("小さい子どもや大人", "小さいお子様も大人も大歓迎"),
        ("興味のある方", "興味のある方は是非ご参加ください"),
        ("関心のある方", "関心のある方はお気軽にご参加ください"),
        ("日本ワインの歴史に興味がある方", "日本ワインの歴史に興味がある方におすすめです"),
    ],
)
def test_an_invitation_is_not_who_the_event_is_for(value, words):
    assert not kept_audience(value, words)


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ("小学生とその保護者", "対象 小学生とその保護者(未就学児は入場できません)"),
        ("市内在住の方", "対象者:市内在住の方 参加費:無料"),
        ("高校生", "参加資格 高校生(保護者の見学も大歓迎)"),
        ("市内在住の小学生", "【参加者】市内在住の小学生 費用無料"),
        ("小学生と保護者", "小学生と保護者 定員20組 無料"),
        ("小学生", "小学生20名(参加費無料)"),
        ("中学生以上", "中学生以上(小学生以下不可)"),
        ("小学生以上", "小学生以上(小学3年生以下は保護者同伴)"),
        ("65歳以上の市民", "65歳以上の市民 ※車での来場はご遠慮ください"),
        ("市内在住の方", "市内在住の方に限ります。電話での申込不可"),
    ],
)
def test_a_note_or_invitation_that_follows_the_audience_does_not_drop_it(value, words):
    assert kept_audience(value, words)


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ("どなたでも", "どなたでも無料で入場できます"),
        ("誰でも", "誰でも大歓迎"),
        ("未就学児入場不可", "※未就学児入場不可"),
        ("未就学児の入場はご遠慮ください", "未就学児の入場はご遠慮ください"),
    ],
)
def test_an_audience_that_is_open_to_all_or_says_who_may_not_come_is_kept(value, words):
    assert kept_audience(value, words)


@pytest.mark.parametrize(
    ("value", "words"),
    [
        ("市内在住の親子", "市内在住の親子"),
        ("小学生", "小学生(保護者同伴)"),
        ("中学生以上", "中学生以上入場可"),
        ("中学生以上の方", "中学生以上の方は参加できます"),
        ("親子", "親子自然教室"),
        ("親子", "親子で楽しめるコンサート"),
    ],
)
def test_an_audience_without_a_label_is_kept_when_its_words_read_as_a_limit_or_as_the_name_of_the_event(value, words):
    assert kept_audience(value, words)


def test_a_word_from_a_sentence_on_the_aim_of_the_event_still_passes_since_only_the_prompt_can_tell_an_aim_apart():
    assert kept_audience("市民", "市民の交流を深める")


def test_a_dropped_audience_raises_no_flag_because_its_words_are_on_the_page_and_an_empty_audience_needs_no_review():
    words = "未就学児も入場できます"
    summary = summary_of("作家が出品します。", audiences=[EvidencedText(value="未就学児", evidence=words)])
    result = verify_summary(summary, f"{PAGE}\n{words}", (NAME,))
    assert (result.text, result.audiences, result.flags) == ("作家が出品します。", [], [])


@pytest.mark.parametrize("value", ["未就学児", "どなたでも"])
def test_a_dropped_audience_leaves_no_evidence_behind_even_when_the_same_audience_is_kept_from_other_words(value):
    note = "未就学児も入場できます"
    audiences = [
        EvidencedText(value="未就学児", evidence=note),
        EvidencedText(value=value, evidence=f"対象 {value}"),
    ]
    page = f"{PAGE}\n{note}\n対象 {value}"
    after = attach_summary(record(), page, FakeSummaryModel(summary_of(audiences=audiences)))
    assert (after.audiences, after.evidence["audiences"]) == ([value], f"対象 {value}")


class FakeSummaryModel:
    model = "fake-summary"

    def __init__(self, result: EventSummary | Exception):
        self.result = result
        self.calls: list[tuple[str, str, dict]] = []

    def summarize(self, page_text: str, page_url: str, facts: dict) -> EventSummary:
        self.calls.append((page_text, page_url, facts))
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


def test_attach_summary_sets_the_summary_the_audiences_and_their_evidence_without_touching_other_fields():
    audiences = [EvidencedText(value="どなたでも", evidence="対象 どなたでも")]
    model = FakeSummaryModel(summary_of("作家が出品します。", audiences=audiences))
    before = record()
    after = attach_summary(before, PAGE, model)
    assert after.summary == "作家が出品します。"
    assert after.audiences == ["どなたでも"]
    assert after.evidence["summary"] == GOOD_EVIDENCE
    assert after.evidence["audiences"] == "対象 どなたでも"
    untouched = {"summary", "audiences", "evidence"}
    assert after.model_dump(exclude=untouched) == before.model_dump(exclude=untouched)


def test_attach_summary_gives_the_model_the_page_text_the_url_and_only_verified_facts():
    model = FakeSummaryModel(summary_of())
    attach_summary(record(), PAGE, model)
    facts = {"name": NAME, "venue_name": "牛久市中央生涯学習センター", "fee_text": "無料", "is_free": True}
    assert model.calls == [(PAGE, "https://a.example/e/1.html", facts)]


def test_attach_summary_without_a_model_returns_the_record_unchanged():
    before = record()
    assert attach_summary(before, PAGE, None) == before


@pytest.mark.parametrize(
    "error",
    [RefusedError("declined"), ExtractionFailed("no output"), RuntimeError("network")],
    ids=["refusal", "no parsed output", "other failure"],
)
def test_a_failing_summary_call_keeps_the_event_and_flags_the_failure(error):
    after = attach_summary(record(), PAGE, FakeSummaryModel(error))
    assert after.summary is None
    assert after.flags == ["summary_failed"]
    assert after.name == NAME


def test_a_rejected_summary_keeps_its_draft_for_the_review_page_and_flags_the_reason_and_the_field():
    after = attach_summary(record(), PAGE, FakeSummaryModel(summary_of("ぜひ足を運んでください。")))
    assert after.summary == "ぜひ足を運んでください。"
    assert after.flags == ["summary_rejected:style", "evidence_mismatch:summary"]
    assert after.evidence["summary"] == GOOD_EVIDENCE


def test_a_rejected_summary_with_no_sentences_leaves_the_summary_empty_and_raises_no_flag():
    after = attach_summary(record(), PAGE, FakeSummaryModel(EventSummary(sentences=[], audiences=[])))
    assert after.summary is None and after.flags == []


def test_the_summary_model_is_always_haiku_whatever_the_extraction_model_is():
    assert SUMMARY_MODEL == "claude-haiku-5-5"
    assert ClaudeSummaryModel(SimpleNamespace()).model == "claude-haiku-5-5"


def make_client(**response):
    seen: dict = {}

    def parse(**kwargs):
        seen.update(kwargs)
        data = dict(stop_reason="end_turn", stop_details=None, parsed_output=summary_of("作家が出品します。"))
        data.update(response)
        return SimpleNamespace(**data)

    return SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse))), seen


def test_the_claude_call_sends_haiku_the_prompt_with_the_japanese_rules_and_the_page_with_its_facts():
    client, seen = make_client()
    result = ClaudeSummaryModel(client).summarize(PAGE, "https://a.example/e/1.html", {"name": NAME})
    assert result.sentences[0].text == "作家が出品します。"
    assert seen["model"] == "claude-haiku-5-5"
    assert seen["output_format"] is EventSummary
    assert seen["system"] == SYSTEM_PROMPT
    assert "日本語の決まり" in SYSTEM_PROMPT and "一字一句そのまま" in SYSTEM_PROMPT
    content = seen["messages"][0]["content"]
    assert "https://a.example/e/1.html" in content and PAGE in content and NAME in content


def test_the_claude_call_raises_when_the_model_declines_or_returns_nothing():
    declined, _ = make_client(stop_reason="refusal", stop_details=SimpleNamespace(category="x"))
    with pytest.raises(RefusedError):
        ClaudeSummaryModel(declined).summarize(PAGE, "u", {})
    empty, _ = make_client(parsed_output=None)
    with pytest.raises(ExtractionFailed):
        ClaudeSummaryModel(empty).summarize(PAGE, "u", {})


def test_the_prompt_version_names_the_summary_prompt():
    assert SUMMARY_PROMPT_VERSION == "summary-event-v2"


class FakePageModel:
    model = "fake-page"

    def extract(self, text, url):
        return event_page(
            name=EvidencedText(value=NAME, evidence=NAME),
            occurrences=[
                AIOccurrence(
                    starts_on="2026-12-20",
                    ends_on="2026-12-20",
                    start_time=None,
                    end_time=None,
                    evidence=DATE_LINE,
                )
            ],
            venue_name=EvidencedText(value="牛久市中央生涯学習センター", evidence="会場 牛久市中央生涯学習センター"),
            organizer_name=nothing(),
        )


def make_adapter(summary_model=None, budget=None) -> AIEventAdapter:
    adapter = AIEventAdapter(
        spec=None, city_slug="ushiku", listing_url="https://a.example/rss.xml", listing_kind="rss"
    )
    return adapter.bind(FakePageModel(), budget or AIBudget(limit=5), summary_model)


def event_document() -> FetchResult:
    body = ("<html><body><main>" + PAGE.replace("\n", "<br>") + "</main></body></html>").encode()
    return FetchResult(url="https://a.example/e/1.html", status=200, content_type="text/html", body=body)


def test_the_event_adapter_attaches_the_summary_and_the_audiences_to_the_extracted_event():
    audiences = [EvidencedText(value="どなたでも", evidence="対象 どなたでも")]
    adapter = make_adapter(FakeSummaryModel(summary_of("作家が出品します。", audiences=audiences)))
    [event] = adapter.extract(event_document(), ExtractContext(today=date(2026, 12, 9)))
    assert (event.summary, event.audiences) == ("作家が出品します。", ["どなたでも"])
    assert event.fee_text == "無料"


def test_the_event_adapter_without_a_summary_model_leaves_the_summary_empty():
    [event] = make_adapter().extract(event_document(), ExtractContext(today=date(2026, 12, 9)))
    assert (event.summary, event.audiences) == (None, [])


def test_the_event_adapter_does_not_spend_the_document_budget_on_the_summary_call():
    budget = AIBudget(limit=1)
    summary_model = FakeSummaryModel(summary_of("作家が出品します。"))
    make_adapter(summary_model, budget).extract(event_document(), ExtractContext(today=date(2026, 12, 9)))
    assert (budget.used, len(summary_model.calls)) == (1, 1)


def test_the_event_adapter_skips_the_summary_call_for_pages_that_are_not_events():
    class NotAnEvent:
        model = "fake-page"

        def extract(self, text, url):
            return event_page(is_event=False, is_event_reason="制度の説明")

    summary_model = FakeSummaryModel(summary_of("作家が出品します。"))
    adapter = AIEventAdapter(
        spec=None, city_slug="ushiku", listing_url="https://a.example/rss.xml", listing_kind="rss"
    ).bind(NotAnEvent(), AIBudget(limit=5), summary_model)
    assert adapter.extract(event_document(), ExtractContext(today=date(2026, 12, 9))) == []
    assert summary_model.calls == []


def test_the_prompt_version_records_both_prompts_only_when_a_summary_model_is_bound():
    assert make_adapter(FakeSummaryModel(summary_of())).prompt_version == "event-v1+summary-event-v2"
    assert make_adapter().prompt_version == "event-v1"


def test_build_adapters_hands_the_summary_model_to_every_ai_adapter():
    summary_model = FakeSummaryModel(summary_of())
    adapters = build_adapters(FakePageModel(), AIBudget(limit=1), summary_model)
    ai = [a for a in adapters.values() if isinstance(a, AIEventAdapter)]
    assert ai and all(a.summary_model is summary_model for a in ai)


def test_the_summary_call_has_no_server_side_fallback_so_no_other_model_can_answer():
    client, seen = make_client(usage=SimpleNamespace(input_tokens=1, output_tokens=1))
    ClaudeSummaryModel(client).summarize(PAGE, "u", {})
    assert "fallbacks" not in seen and "betas" not in seen


def test_the_summary_call_charges_the_budget_and_is_skipped_when_the_cost_limit_is_reached():
    client, seen = make_client(usage=SimpleNamespace(input_tokens=2000, output_tokens=1000))
    budget = AIBudget(limit=5, cost_limit_usd=1.0)
    ClaudeSummaryModel(client, budget=budget).summarize(PAGE, "u", {})
    assert budget.spent_usd == pytest.approx(2000 * 0.10 / 1e6 + 1000 * 0.50 / 1e6)
    seen.clear()
    spent = AIBudget(limit=5, cost_limit_usd=0.0)
    with pytest.raises(BudgetExceeded):
        ClaudeSummaryModel(client, budget=spent).summarize(PAGE, "u", {})
    assert seen == {}


def test_the_summary_call_has_as_much_room_as_the_extraction_since_thinking_before_the_answer_uses_it_too():
    client, summary_call = make_client(usage=SimpleNamespace(input_tokens=1, output_tokens=1))
    ClaudeSummaryModel(client).summarize(PAGE, "u", {})
    client, page_call = make_client(usage=SimpleNamespace(input_tokens=1, output_tokens=1))
    ClaudePageModel(client, "claude-haiku-5-5").extract(PAGE, "u")
    assert summary_call["max_tokens"] == page_call["max_tokens"] == 16_000


def test_a_summary_that_fills_all_its_room_on_the_longest_page_costs_under_2_cents_so_the_cost_limits_still_hold():
    client, seen = make_client()
    ClaudeSummaryModel(client).summarize(PAGE, "u", {})
    two_tokens_a_character = SimpleNamespace(input_tokens=2 * 41_000, output_tokens=seen["max_tokens"])
    assert call_cost("claude-haiku-5-5", two_tokens_a_character) < 0.02


def test_a_summary_skipped_for_cost_leaves_the_event_with_a_summary_failed_flag():
    class OverBudget:
        def summarize(self, page_text, page_url, facts):
            raise BudgetExceeded("cost limit reached")

    after = attach_summary(record(), PAGE, OverBudget())
    assert after.flags == ["summary_failed"] and after.summary is None


def long_document(characters: int) -> FetchResult:
    body = ("<html><body><main>" + "あ" * characters + "</main></body></html>").encode()
    return FetchResult(url="https://a.example/e/long.html", status=200, content_type="text/html", body=body)


def test_a_page_over_40000_characters_is_refused_before_any_call_so_input_stays_under_the_100k_token_price_step():
    from tsukuba_pipeline.adapters.ai_events import PageTooLong

    budget = AIBudget(limit=5)
    summary_model = FakeSummaryModel(summary_of("作家が出品します。"))
    with pytest.raises(PageTooLong):
        make_adapter(summary_model, budget).extract(long_document(40_001), ExtractContext(today=date(2026, 12, 9)))
    assert budget.used == 0
    assert summary_model.calls == []


def test_a_page_of_exactly_40000_characters_is_still_sent():
    from tsukuba_pipeline.extract_ai import too_long

    assert not too_long("あ" * 40_000)
    assert too_long("あ" * 40_001)
