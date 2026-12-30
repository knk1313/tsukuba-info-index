import json
import logging
import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, time, timedelta
from itertools import pairwise
from typing import Any
from urllib.parse import urljoin, urlsplit

from bs4 import Tag

from tsukuba_pipeline.adapters.ai_events import led_elsewhere
from tsukuba_pipeline.adapters.base import (
    HALL_SCHEDULE_SLUG,
    ExtractContext,
    FetchedDocuments,
    FetchFailure,
    SourceSpec,
)
from tsukuba_pipeline.adapters.event_pages import (
    AMOUNT,
    FAILURES_BEFORE_STOPPING,
    fee_is_free,
    fee_with_charges,
    readable,
    text_lines,
)
from tsukuba_pipeline.adapters.events import SITE_FACTS_LICENSE, Slot, japan_today, separate_slots, sessions, upcoming
from tsukuba_pipeline.event_categories import classify_event
from tsukuba_pipeline.http import FetchResult, PoliteFetcher
from tsukuba_pipeline.reconcile import PAGE_READ
from tsukuba_pipeline.records import EventRecord, Record

log = logging.getLogger(__name__)

SITE = "https://www.tcf.or.jp"
LIST_URL = f"{SITE}/exhibition/"
COLUMNS = ("公演名", "日程", "場所", "備考")

_PAGE = re.compile(r"/exhibition/(\d+)/?")
_DATE = re.compile(r"(?:(\d{4})年\s*)?(?:(?<!\d)(\d{1,2})月\s*)?(?<!\d)(\d{1,2})日(?:\s*\([^)]*\))?")
_REIWA = re.compile(r"令和\s*(\d+|元)年")
_SLASHES = re.compile(r"(\d{4})/(\d{1,2})/(\d{1,2})")
_BETWEEN = r"\s*(?:[~〜ー–−‐-]|から)\s*"
_CLOCK = re.compile(r"(?<!\d)(?<!\d:)(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])")
_ANY_CLOCK = re.compile(r"\d+:\d+")
_HALF_OF_THE_DAY = re.compile(r"(?:午前|午後|[AP]M)\s*\d", re.IGNORECASE)
_RANGE = re.compile(rf"({_CLOCK.pattern})\s*[~〜-]\s*({_CLOCK.pattern})")
_ITEM_ENDS = re.compile(r"[\n/、,。()]")
_BEFORE_THE_EVENT = re.compile("開場|受付|整理券|配布|物販|リハーサル|集合|入場|発売")
_END = re.compile("終了|終演")
_START = re.compile("開演|開始|スタート|試合時間")
_ABOUT = re.compile("頃|ごろ")
_NOT_OPEN = re.compile("関係者のみ")
_OF_A_CLASS_OR_CLUB = re.compile("(?<!研究)(?<!成果)(?<!活動)発表会|団体戦|対抗戦")
_SOLD_OUT = re.compile(r"\s*[(（](?:予定枚数終了|完売|受付終了)[)）]\s*$")
_SEATS = re.compile(r"[<\[]?(?:全席)?(?:自由席?|指定席?)[>\]]?(?:\(税込\))?")
_CONTACT = re.compile(
    r"(?<!\d)0\d{1,4}[-‐–−(]?\d{1,4}[-‐–−)]?\d{3,4}(?!\d)|@|(?<![A-Z])TEL(?![A-Z])|電話|☎|✉|問い?合", re.IGNORECASE
)
_BUYING_OR_PARKING = re.compile("こちら|チケット(?:情報|取扱)|完売した場合|駐車場")
_CHANGES_AND_REFUNDS = re.compile("キャンセル|払い?戻|変更|開場時間")
_GOODS_OR_PARKING = re.compile(
    r"グッズ|物販|パンフレット|駐車|^(?!.*(?:券|チケット|前売|当日は?\s*[\d,]+円)).*販売", re.DOTALL
)
_PRICE = re.compile(r"[\d百千万]\s*円|¥\s*\d|無料|半額|割引|(?<!駐車場は)有料(?!駐車場)")
_CHILD = "未就学児|幼児|お子様|子ども|子供|こども"
_WHO_OR_WHEN = re.compile(
    rf"{_CHILD}|当日|前売|一般|大人|学生|小学|中学|高校|未就学|[歳才]|障|会員|メンバー|友の会|"
    "シニア|高齢|親子|ペア|指定席|自由席"
)
_ENTRY = re.compile(
    rf"(?:{_CHILD}|\d[歳才]|小学生|中学生|高校生).*"
    r"(?:(?:入場|来場|入館|鑑賞|観覧)(?:.*(?:可|でき|遠慮|断り)|は?(?:いただけ|頂け))|同伴)"
    r"|未就学児(?:は|の方は)?不可"
)
_MAX_ENTRY_CHARS = 40
_BOOKING = re.compile(r"要(?:事前)?(?:申し?込み?|予約)|(?:事前)?(?:申し?込み?|予約)(?:制|が?必要)")
_ONLY_THE_FEE = re.compile(
    r"(?:(?:(?:参加|入場|観覧|受講|鑑賞)[費料]?は?)?(?:無料|有料)|(?:(?:一般|大人)\s*)?[\d,]+円|自由席|全席(?:自由|指定)席?|"
    r"税込|先着(?:順|\d+名)|定員\d+名|です|[\s・、。,:※/()<>\[\]])*"
)
_ANY_BOOKING = re.compile("申し?込|予約")
_CALLED_OFF = re.compile(
    r"(?:^|[【(\[※\s])(?:本)?(?:公演|開催|イベント)?は?(中止|延期)(?=$|[】)\]\s。!]|に|と|の|し|い|で)"
)
_ONLY_IF = re.compile("場合|雨|荒天|悪天候|警報|一部|可能性|前回|昨年")


def _plain(text: str) -> str:
    return re.sub(r"[ \t]+", " ", unicodedata.normalize("NFKC", text)).strip()


def _dates(text: str) -> list[tuple[re.Match[str], date]]:
    found = []
    year = month = None
    for match in _DATE.finditer(text):
        year = int(match[1]) if match[1] else year
        month = int(match[2]) if match[2] else month
        try:
            found.append((match, date(year or 0, month or 0, int(match[3]))))
        except ValueError:
            continue
    return found


def _with_plain_years(text: str) -> str:
    plain = _REIWA.sub(lambda m: f"{2018 + (1 if m[1] == '元' else int(m[1]))}年", _plain(text))
    return _SLASHES.sub(r"\1年\2月\3日", plain)


def listed_days(text: str) -> list[tuple[date, date]]:
    plain = _with_plain_years(text)
    found = _dates(plain)
    spans: list[tuple[date, date]] = [(day, day) for _, day in found]
    for (before, first), (after, last) in pairwise(found):
        if re.fullmatch(_BETWEEN, plain[before.end() : after.start()]) and first < last:
            spans = [span for span in spans if span not in ((first, first), (last, last))]
            spans.append((first, last))
    return sorted(set(spans))


def _clock(text: str) -> time:
    hour, minute = text.split(":")
    return time(int(hour), int(minute))


def _one_time_each(item: str) -> list[str]:
    if len(_CLOCK.findall(_RANGE.sub("0:00", item))) <= 1:
        return [item]
    words = item.split()
    if all(len(_CLOCK.findall(_RANGE.sub("0:00", word))) == 1 for word in words):
        return words
    clocks = list(_CLOCK.finditer(item))
    if clocks[0].start() == 0:
        cuts = [clock.start() for clock in clocks] + [len(item)]
    else:
        cuts = [0, *(clock.end() for clock in clocks[:-1]), len(item)]
    return [item[begin:end] for begin, end in pairwise(cuts)]


def _slots(text: str) -> list[Slot]:
    slots: list[Slot] = []
    if _HALF_OF_THE_DAY.search(text):
        return []
    for part in _ITEM_ENDS.split(text):
        for item in _one_time_each(part.strip()):
            if not _ANY_CLOCK.search(item) or _BEFORE_THE_EVENT.search(item):
                continue
            if span := _RANGE.search(item):
                slots.append((_clock(span[1]), None if _ABOUT.search(item) else _clock(span[2])))
                continue
            if _END.search(item):
                continue
            clock = _CLOCK.search(item)
            if clock is None or not _START.search(item) or _ABOUT.search(item):
                return []
            slots.append((_clock(clock[0]), None))
    return separate_slots(slots)


def stated_times(lines: Sequence[str]) -> dict[date, list[Slot]]:
    plain = _with_plain_years("\n".join(_plain(line) for line in lines))
    dates = [(match, day) for match, day in _dates(plain) if match[2]]
    ends = [*(match.start() for match, _ in dates), len(plain)][1:]
    times: dict[date, list[Slot]] = {}
    for (match, day), end in zip(dates, ends, strict=bool(dates)):
        times[day] = [] if day in times else _slots(plain[match.end() : end])
    return times


def _status(row: dict[str, Any]) -> str:
    for text in (row["name"], row["days"], row["note"]):
        plain = _plain(text)
        if (mark := _CALLED_OFF.search(plain)) and not _ONLY_IF.search(plain):
            return "cancelled" if mark[1] == "中止" else "postponed"
    return "unknown"


def _sentences(lines: Sequence[str]) -> list[tuple[str, bool]]:
    found = []
    for line in lines:
        stated, *notes = re.sub(r"\(\s*※\s*", "(", _plain(line)).split("※")
        found.append((re.sub(r"\(\s*\)", "", stated).strip(), False))
        found += [(sentence.strip(), True) for note in notes for sentence in note.split("。")]
    return [(text, is_note) for text, is_note in found if text and not _CONTACT.search(text)]


def _tells_entry(text: str) -> bool:
    return bool(_ENTRY.search(text)) and not _PRICE.search(text)


def _tells_the_fee(text: str, is_note: bool) -> bool:
    aside = _BUYING_OR_PARKING.search(text) or _CHANGES_AND_REFUNDS.search(text)
    if is_note:
        return bool(_PRICE.search(text) and _WHO_OR_WHEN.search(text)) and not (aside or _GOODS_OR_PARKING.search(text))
    return bool(_PRICE.search(text)) or not (aside or _tells_entry(text))


def _fee_lines(lines: Sequence[str]) -> list[str]:
    return [text for text, is_note in _sentences(lines) if _tells_the_fee(text, is_note)]


def _leaves_out_a_charge(lines: Sequence[str]) -> bool:
    kept = "".join(_fee_lines(lines))
    sentences = [text for line in lines for text in re.split("[※。]", _plain(line))]
    return any(
        AMOUNT.search(re.sub(r"[\s,]", "", text)) and text.strip() not in kept and not _GOODS_OR_PARKING.search(text)
        for text in sentences
    )


def _entry_conditions(lines: Sequence[str]) -> list[str]:
    conditions = [text for text, _ in _sentences(lines) if _tells_entry(text) and len(text) <= _MAX_ENTRY_CHARS]
    return list(dict.fromkeys(conditions))


def _booking(listed_note: str) -> str | None:
    note = _plain(listed_note)
    found = _BOOKING.search(note)
    return found[0] if found and _ONLY_THE_FEE.fullmatch(_BOOKING.sub("", note)) else None


def _fee(lines: Sequence[str], leaves_out_a_charge: bool, listed_note: str) -> tuple[str | None, bool | None]:
    text = " ".join(lines)
    if not re.search("円|無料|有料", text):
        return None, None
    is_free = fee_is_free(_SEATS.sub("", text))
    booking = _booking(listed_note)
    if booking and not _ANY_BOOKING.search(text):
        text += f"({booking})" if text.endswith("無料") else f" {booking}"
    return fee_with_charges(text, {}), None if is_free and leaves_out_a_charge else is_free


def _without_struck_out(part: Tag) -> Tag:
    for withdrawn in part.select('del, s, strike, [style*="line-through"]'):
        withdrawn.decompose()
    return part


def _category(name: str, venue: str) -> str:
    return classify_event(name) or ("sports" if venue.endswith("アリーナ") else "music-culture")


def _cells(row: Tag) -> list[Tag]:
    return row.find_all(["th", "td"], recursive=False)


def parse_list(html: bytes, today: date) -> list[dict[str, Any]]:
    tables = [
        table
        for table in readable(html).find_all("table")
        if (first := table.find("tr")) and tuple(_plain(cell.get_text()) for cell in _cells(first)) == COLUMNS
    ]
    if not tables:
        raise LookupError("つくば文化振興財団のイベント情報に、公演名・日程・場所・備考の表が見つからない")
    rows: dict[str, dict[str, Any]] = {}
    for row in tables[0].find_all("tr")[1:]:
        cells = _cells(row)
        link = cells[0].find("a", href=True) if len(cells) == len(COLUMNS) else None
        url = urljoin(LIST_URL, link["href"]) if link else ""
        if link:
            _without_struck_out(cells[-1])
        name, days, venue, note = (" ".join(text_lines([cell])) for cell in cells) if link else ("",) * 4
        spans = listed_days(days)
        if link and not spans and re.search(r"\d", days):
            log.warning("cannot read the days of %s: %s", url, days)
        if (
            urlsplit(url).netloc != urlsplit(SITE).netloc
            or not _PAGE.fullmatch(urlsplit(url).path)
            or not any(end >= today for _, end in spans)
            or _NOT_OPEN.search(note)
            or _OF_A_CLASS_OR_CLUB.search(name)
        ):
            continue
        same = rows.get(url)
        rows[url] = {
            "url": url,
            "name": name,
            "days": f"{same['days']} {days}" if same else days,
            "venue": venue,
            "note": note,
        }
    return list(rows.values())


def parse_page(html: bytes) -> dict[str, Any] | None:
    soup = _without_struck_out(readable(html))
    for table in soup.find_all("table"):
        found: dict[str, list[str]] = {}
        for row in table.find_all("tr"):
            cells = _cells(row)
            if len(cells) == 2:
                found.setdefault(re.sub(r"\s", "", _plain(cells[0].get_text())), list(text_lines([cells[1]])))
        when = found.get("開催日時") or found.get("日時")
        if when:
            entry = found.get("料金") or found.get("入場方法") or []
            return {
                "when": when,
                "fee": _fee_lines(entry),
                "leaves_out_a_charge": _leaves_out_a_charge(entry),
                "entry": _entry_conditions(entry),
                "closed": any(_NOT_OPEN.search(line) for line in entry),
            }
    return None


@dataclass(frozen=True)
class TsukubaHallsAdapter:
    spec: SourceSpec

    def fetch(self, fetcher: PoliteFetcher) -> Sequence[FetchResult]:
        documents: list[FetchResult] = []
        failures: list[FetchFailure] = []
        in_a_row = 0
        for row in parse_list(fetcher.get(LIST_URL).body, japan_today()):
            try:
                page = fetcher.get(row["url"])
                facts = None if led_elsewhere(page) else parse_page(page.body)
                if facts is None:
                    raise LookupError("日時の表が見つからない")
                in_a_row = 0
            except Exception as error:
                log.warning("skip %s: %r", row["url"], error)
                failures.append(FetchFailure(row["url"], repr(error)))
                in_a_row += 1
                if in_a_row == FAILURES_BEFORE_STOPPING:
                    break
                continue
            body = json.dumps(row | {"page": facts}, ensure_ascii=False, sort_keys=True).encode()
            documents.append(FetchResult(row["url"], page.status, "application/json", body))
        return FetchedDocuments(documents, failures)

    def extract(self, document: FetchResult, context: ExtractContext) -> Sequence[Record]:
        row = json.loads(document.body)
        page = row["page"]
        times = stated_times(page["when"])
        spans = listed_days(row["days"])
        if page["closed"]:
            return []
        occurrences = [
            occurrence
            for begin, end in spans
            for occurrence in sessions([(begin, end)], times.get(begin, []) if begin == end else [])
        ]
        future = upcoming(occurrences, context.today)
        if not future:
            return []
        path = _PAGE.fullmatch(urlsplit(row["url"]).path)
        assert path is not None
        fee, is_free = _fee(page["fee"], page["leaves_out_a_charge"], row["note"])
        name = _SOLD_OUT.sub("", row["name"])
        return [
            EventRecord(
                external_key=path[1],
                source_url=row["url"],
                name=name,
                event_status=_status(row),
                city_slug="tsukuba",
                category_slug=_category(name, row["venue"]),
                occurrences=future,
                venue_name=row["venue"] or None,
                fee_text=fee,
                is_free=is_free,
                audiences=page["entry"],
                official_url=row["url"],
                flags=[PAGE_READ],
            )
        ]


TSUKUBA_HALLS = TsukubaHallsAdapter(
    spec=SourceSpec(
        slug=HALL_SCHEDULE_SLUG,
        name="つくば文化振興財団のイベント情報",
        url=LIST_URL,
        fetch_method="html",
        license=SITE_FACTS_LICENSE,
        attribution="公益財団法人つくば文化振興財団「イベント情報」",
        commercial_use="allowed",
        permission_required=False,
        fetch_interval=timedelta(days=1),
        open_data=False,
        notes="ノバホール、つくばカピオなどの催しの、名称、日時、会場、料金、入場の条件、申込の要否だけを使う。"
        "紹介文、写真、主催者、電話番号、メールアドレスは使わない。利用規約のページはなく、著作権の表示だけがある（2026-12-28に確認）",
    )
)
