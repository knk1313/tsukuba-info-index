import { afterEach, describe, expect, it, vi } from "vitest";
import placePages from "../../app/_site/PlacePages.tsx?raw";
import { absoluteUrl } from "./config";
import { breadcrumbJsonLd, eventJsonLd, placeJsonLd, serializeJsonLd, webPageJsonLd, websiteJsonLd } from "./jsonld";
import { detailMetadata, eventDescription, eventHeading, listLanding, listMetadata, placeDescription, placeHeading, regionMetadata } from "./metadata";

afterEach(() => vi.unstubAllEnvs());

describe("list metadata", () => {
  it("indexes an unfiltered list with a canonical URL of its own", () => {
    const meta = listMetadata("/events", {}, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.robots).toBeUndefined();
  });

  it("keeps page numbers in the canonical URL so later pages stay indexable", () => {
    const meta = listMetadata("/events", { page: "3" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events?page=3");
    expect(meta.robots).toBeUndefined();
    expect(meta.title).toContain("3ページ目");
  });

  it("does not index filtered lists and points them to the plain list", () => {
    const meta = listMetadata("/events", { city: "tsukuba", page: "2" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("treats empty query values as no condition", () => {
    expect(listMetadata("/events", { q: "" }, "イベントを探す", "説明").robots).toBeUndefined();
  });
});

describe("lists that are pages of their own in search results", () => {
  const categories = [
    { slug: "kids", name: "子ども向け" },
    { slug: "library", name: "図書館" },
  ];
  const events = { subject: "イベント", categories, weekend: { from: "2026-12-26", to: "2026-12-27" } } as const;
  const places = { subject: null, categories, weekend: null } as const;

  it("treats a list narrowed to one category as a page of its own, as Walkerplus, Iko-yo, Enjoy Tokyo, Eventbrite and Asoview do, with a title that names the category", () => {
    expect(listLanding({ category: "kids" }, events)).toEqual({
      query: "category=kids",
      heading: "子ども向けのイベントを探す",
      title: "つくば周辺の子ども向けのイベント",
      lead: "つくば市と周辺の市町村で開かれる子ども向けのイベント",
      tail: "を、開催日、市町村、料金で探せます。出典と最終確認日時つきです。",
    });
    expect(listLanding({ category: ["library"] }, places)).toEqual({
      query: "category=library",
      heading: "図書館を探す",
      title: "つくば周辺の図書館",
      lead: "つくば市と周辺の市町村の図書館",
      tail: "を、市町村や設備で探せます。出典と最終確認日時つきです。",
    });
  });

  it("does not repeat the word when the category name already ends with it, so 地域イベント is not written as 地域イベントのイベント", () => {
    const landing = listLanding({ category: "community" }, { ...events, categories: [{ slug: "community", name: "地域イベント" }] });
    expect(landing?.heading).toBe("地域イベントを探す");
    expect(landing?.title).toBe("つくば周辺の地域イベント");
    expect(landing?.lead).toBe("つくば市と周辺の市町村で開かれる地域イベント");
  });

  it("treats the events of this weekend as a page of its own, but only for events, and names the days in the title and heading as Walkerplus, Iko-yo and Machiiko do", () => {
    expect(listLanding({ date: "weekend" }, events)).toEqual({
      query: "date=weekend",
      heading: "今週末のイベント 12/26(土)・27(日)",
      title: "つくば周辺の今週末のイベント【12/26(土)・27(日)】",
      lead: "つくば市と周辺の市町村で今週末（12/26(土)・27(日)）に開かれるイベント",
      tail: "を、市町村、種類、料金で探せます。出典と最終確認日時つきです。",
    });
  });

  it("treats the children's events of this weekend as a page of its own, whatever order the conditions come in, since parents look for exactly that", () => {
    const landing = listLanding({ category: "kids", date: "weekend" }, events);
    expect(landing).toEqual({
      query: "date=weekend&category=kids",
      heading: "今週末の子ども向けのイベント 12/26(土)・27(日)",
      title: "つくば周辺の今週末の子ども向けのイベント【12/26(土)・27(日)】",
      lead: "つくば市と周辺の市町村で今週末（12/26(土)・27(日)）に開かれる子ども向けのイベント",
      tail: "を、市町村、料金で探せます。出典と最終確認日時つきです。",
    });
    const meta = listMetadata("/events", { date: "weekend", category: "kids" }, "イベントを探す", "説明", { landing, count: 3 });
    expect(meta.alternates?.canonical).toBe("/events?date=weekend&category=kids");
    expect(meta.robots).toBeUndefined();
    expect(listLanding({ category: "kids", date: "weekend" }, places)).toBeNull();
  });

  it("writes one day when the weekend is down to Sunday, the month once when both days are in it, and the month of each day when they are in different months or years", () => {
    const title = (from: string, to: string) => listLanding({ date: "weekend" }, { ...events, weekend: { from, to } })?.title;
    expect(title("2026-12-27", "2026-12-27")).toBe("つくば周辺の今週末のイベント【12/27(日)】");
    expect(title("2027-02-27", "2027-02-28")).toBe("つくば周辺の今週末のイベント【2/27(土)・28(日)】");
    expect(title("2027-07-31", "2027-08-01")).toBe("つくば周辺の今週末のイベント【7/31(土)・8/1(日)】");
    expect(title("2022-12-31", "2023-01-01")).toBe("つくば周辺の今週末のイベント【12/31(土)・1/1(日)】");
  });

  it("keeps the page number out of the decision, so later pages of such a list are pages of their own too", () => {
    expect(listLanding({ category: "kids", page: "2" }, events)?.query).toBe("category=kids");
  });

  it("does not treat other lists this way: another date, several categories, an unknown category, or any second condition such as a sort order", () => {
    for (const params of [
      { date: "today" },
      { date: "month" },
      { category: ["kids", "library"] },
      { category: "unknown" },
      { category: "kids", city: "tsukuba" },
      { category: "kids", sort: "new" },
      { category: "kids", q: "祭り" },
      { date: "weekend", category: "library" },
      { date: "weekend", category: ["kids", "library"] },
      { date: "weekend", category: "kids", city: "tsukuba" },
      { city: "tsukuba" },
      {},
    ]) {
      expect(listLanding(params, events), JSON.stringify(params)).toBeNull();
    }
    expect(listLanding({ date: "weekend" }, places)).toBeNull();
    expect(listLanding({ date: "weekend" }, { ...events, weekend: null })).toBeNull();
  });

  it("ignores parameters the lists do not read, such as the ones ad and analytics links add, so a shared link stays the page it was", () => {
    for (const extra of [{ utm_source: "x" }, { fbclid: "abc" }, { gclid: "abc" }, { _gl: "1" }]) {
      expect(listLanding({ category: "kids", ...extra }, events)?.query, JSON.stringify(extra)).toBe("category=kids");
      const plain = listMetadata("/events", extra, "イベントを探す", "説明");
      expect(plain.robots, JSON.stringify(extra)).toBeUndefined();
      expect(plain.alternates?.canonical).toBe("/events");
    }
  });

  it("reads page numbers above 1000 as the first page, as the lists themselves do, so the canonical URL and title never name a page that is not shown", () => {
    const meta = listMetadata("/events", { page: "1001" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.title).not.toContain("ページ目");
    expect(listMetadata("/events", { page: "1000" }, "イベントを探す", "説明").alternates?.canonical).toBe("/events?page=1000");
  });

  it("indexes such a list with a canonical URL of its own that keeps the condition, and the page number on later pages", () => {
    const landing = listLanding({ category: "kids" }, events);
    const first = listMetadata("/events", { category: "kids" }, "イベントを探す", "説明", { landing, count: 12 });
    expect(first.alternates?.canonical).toBe("/events?category=kids");
    expect(first.robots).toBeUndefined();
    expect(first.title).toBe("つくば周辺の子ども向けのイベント | つくばについて");
    expect(first.description).toBe(
      "つくば市と周辺の市町村で開かれる子ども向けのイベント12件を、開催日、市町村、料金で探せます。出典と最終確認日時つきです。",
    );
    expect(first.openGraph?.url).toBe("/events?category=kids");
    const third = listMetadata("/events", { category: "kids", page: "3" }, "イベントを探す", "説明", { landing, count: 45 });
    expect(third.alternates?.canonical).toBe("/events?category=kids&page=3");
    expect(third.title).toContain("3ページ目");
  });

  it("does not index such a list while it has nothing to show, as Walkerplus does for a category without events", () => {
    const landing = listLanding({ date: "weekend" }, events);
    const meta = listMetadata("/events", { date: "weekend" }, "イベントを探す", "説明", { landing, count: 0 });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.description).toBe(
      "つくば市と周辺の市町村で今週末（12/26(土)・27(日)）に開かれるイベントを、市町村、種類、料金で探せます。出典と最終確認日時つきです。",
    );
    expect(meta.alternates?.canonical).toBe("/events?date=weekend");
  });

  it("points a list that differs only in its sort order to the plain list without noindex, since Google asks for the canonical alone when the content is the same", () => {
    const meta = listMetadata("/events", { sort: "new", page: "2" }, "イベントを探す", "説明");
    expect(meta.alternates?.canonical).toBe("/events");
    expect(meta.robots).toBeUndefined();
  });

  it("still does not index a sorted list that has another condition", () => {
    expect(listMetadata("/events", { sort: "new", city: "tsukuba" }, "イベントを探す", "説明").robots).toEqual({ index: false, follow: true });
  });
});

describe("detail metadata", () => {
  it("stops indexing archived pages but keeps their links followable", () => {
    expect(detailMetadata("/events/a", "祭り", "説明", true).robots).toEqual({ index: false, follow: true });
    expect(detailMetadata("/events/a", "祭り", "説明", false).robots).toBeUndefined();
  });
});

describe("descriptions are built from facts only", () => {
  it("lists the date, place and fee of an event", () => {
    expect(eventDescription({ name: "冬祭り", city: "守谷市", dateText: "2026/12/20(日)", venue: "中央公民館", feeText: "無料" })).toBe(
      "守谷市で開かれる「冬祭り」の開催情報。日時：2026/12/20(日)。場所：中央公民館、守谷市。料金：無料。出典と最終確認日時を確かめられます。",
    );
  });

  it("skips unknown facts instead of writing placeholders", () => {
    expect(eventDescription({ name: "冬祭り", city: null, dateText: null, venue: null, feeText: null })).toBe(
      "つくば周辺で開かれる「冬祭り」の開催情報。出典と最終確認日時を確かめられます。",
    );
  });

  it("says whether a place has parking, since people search for a park together with the word parking", () => {
    const park = { name: "さくら交通公園", city: "つくば市", category: "公園", address: "茨城県つくば市吾妻四丁目3番地3", hours: null };
    expect(placeDescription({ ...park, parking: "yes", access: "駐車場42台" })).toBe(
      "つくば市の公園「さくら交通公園」の情報。駐車場：42台。住所：茨城県つくば市吾妻四丁目3番地3。",
    );
    expect(placeDescription({ ...park, parking: "yes", access: "駐車場332台（有料）" })).toContain("駐車場：332台（有料）。");
    expect(placeDescription({ ...park, parking: "yes", access: "バス停から徒歩3分" })).toContain("駐車場：あり。");
    expect(placeDescription({ ...park, parking: "no", access: null })).toContain("駐車場：なし。");
  });

  it("puts the facilities of a park first, with their fees, and says when parking is free", () => {
    const park = { name: "大池公園", city: "つくば市", category: "公園", address: "茨城県つくば市北条1477番地1", hours: null, parking: "yes", access: "駐車場150台（無料）" };
    expect(placeDescription({ ...park, facilities: "テニスコート2面（1面2時間530円）、野球場（2時間30分1,060円）" })).toBe(
      "つくば市の公園「大池公園」の情報。施設：テニスコート2面（1面2時間530円）、野球場（2時間30分1,060円）。駐車場：150台（無料）。住所：茨城県つくば市北条1477番地1。",
    );
  });

  it("leaves the fees out of a long list of facilities instead of cutting an amount in the middle", () => {
    const facilities = "テニスコート8面（1面2時間530円、照明30分220円）、野球場（2時間30分2,670円、照明30分2,670円、12〜2月は休み）、多目的広場（2時間 全面3,140円、半面1,570円）";
    const text = placeDescription({ name: "茎崎運動公園", city: "つくば市", category: "公園", address: null, hours: null, facilities });
    expect(text).toBe("つくば市の公園「茎崎運動公園」の情報。施設：テニスコート8面、野球場、多目的広場。");
  });

  it("does not pick a number of parking spaces out of free text, where it may be only one of several lots", () => {
    const place = { name: "体育館", city: "土浦市", category: null, address: null, hours: null, parking: "yes" };
    for (const access of ["第1駐車場30台、第2駐車場50台", "臨時駐車場20台（イベント時のみ）", "駐車場20台（イベント時のみ）"]) {
      expect(placeDescription({ ...place, access })).toContain("駐車場：あり。");
    }
  });

  it("says which play equipment a park is known to have, and nothing when it is not known", () => {
    const park = { name: "つつじ公園", city: "守谷市", category: "公園", address: "茨城県守谷市御所ケ丘二丁目6番地", hours: null };
    expect(placeDescription({ ...park, play: { playground: "yes", sandbox: "yes" } })).toBe(
      "守谷市の公園「つつじ公園」の情報。遊び場：遊具、砂場。住所：茨城県守谷市御所ケ丘二丁目6番地。",
    );
    expect(placeDescription({ ...park, play: { sandbox: "yes" } })).toContain("遊び場：砂場。");
    expect(placeDescription({ ...park, play: { playground: "no", sandbox: "unknown" } })).not.toContain("遊び場");
    expect(placeDescription(park)).not.toContain("遊び場");
  });

  it("says nothing about parking when it is not known", () => {
    const park = { name: "さくら公園", city: "つくば市", category: "公園", address: null, hours: null };
    expect(placeDescription(park)).not.toContain("駐車場");
    expect(placeDescription({ ...park, parking: "unknown", access: null })).not.toContain("駐車場");
  });

  it("answers what people look up first: hours, closing days, fee, reservation and parking come before the address", () => {
    expect(
      placeDescription({
        name: "中央体育館", city: "守谷市", category: "体育館", address: "茨城県守谷市1", hours: "9:00〜21:00\n受付は20:30まで", closed: "月曜日",
        fee: "1時間200円", reservation: "窓口で申込", parking: "yes", access: null,
      }),
    ).toBe(
      "守谷市の体育館「中央体育館」の情報。利用時間：9:00〜21:00、受付は20:30まで。休み：月曜日。料金：1時間200円。予約：窓口で申込。駐車場：あり。住所：茨城県守谷市1。",
    );
  });

  it("gives a sports facility only the first sentence of its fee, and only its desk when the way to book does not fit, so a long fee does not push 予約 out", () => {
    const gym = {
      name: "桜総合体育館", city: "つくば市", category: "体育館・スポーツ施設", categorySlug: "sports", address: "茨城県つくば市流星台63", hours: "9:00〜22:00",
      closed: "第1・第3月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）",
      fee: "アリーナ1時間 全面830円、半面410円。トレーニングルーム1人1時間50円。アマチュアのスポーツで入場料を取らない場合の額",
      reservation: "申込先：桜総合体育館。28日前から窓口、27日前からつくば市体育施設web予約サービス（要登録）で予約",
    };
    const lead = "つくば市の体育館・スポーツ施設「桜総合体育館」の情報。利用時間：9:00〜22:00。";
    const fee = "料金：アリーナ1時間 全面830円、半面410円。";
    expect(placeDescription(gym)).toBe(
      `${lead}休み：第1・第3月曜日（祝日の場合はその翌日）、年末年始（12月28日〜1月4日）。${fee}予約：申込先：桜総合体育館。住所：茨城県つくば市流星台63。`,
    );
    expect(placeDescription({ ...gym, closed: null })).toBe(
      `${lead}${fee}予約：申込先：桜総合体育館。28日前から窓口、27日前からつくば市体育施設web予約サービス（要登録）で予約。住所：茨城県つくば市流星台63。`,
    );
    expect(placeDescription({ ...gym, categorySlug: "library" })).toContain("トレーニングルーム1人1時間50円");
  });

  it("keeps place descriptions within 160 characters by shortening a long fact, and leaves out a fact that no longer fits instead of cutting it", () => {
    const text = placeDescription({ name: "図書館", city: "土浦市", category: "図書館", address: "い".repeat(50), hours: "あ".repeat(200), closed: "う".repeat(50), parking: "yes" });
    expect(text.length).toBeLessThanOrEqual(160);
    expect(text).toContain(`利用時間：${"あ".repeat(59)}…。`);
    expect(text).toContain("駐車場：あり。");
    expect(text).not.toContain("住所");
    expect(text.endsWith("。")).toBe(true);
  });
});

describe("detail titles", () => {
  const place = { name: "高崎サッカー場", city: "つくば市" };

  it("names up to three facts the page really has, so a search for the name shows that the answer is there", () => {
    expect(placeHeading({ ...place, hours: "9:00〜17:00", closed: "月曜日", fee: null, reservation: "窓口" })).toBe("高崎サッカー場（つくば市）の利用時間・休み・予約");
    expect(placeHeading({ ...place, hours: "9:00〜17:00", closed: "月曜日", fee: "無料", reservation: "窓口" })).toBe("高崎サッカー場（つくば市）の利用時間・休み・料金");
    expect(placeHeading({ ...place, hours: null, parking: "yes" })).toBe("高崎サッカー場（つくば市）の駐車場");
  });

  it("keeps 予約 in the title of a sports facility when its fee is known too, since people look for the name together with 予約, and other places keep the usual order", () => {
    const known = { ...place, hours: "9:00〜17:00", closed: "2月", fee: "2時間1,570円", reservation: "28日前から窓口で予約" };
    expect(placeHeading({ ...known, categorySlug: "sports" })).toBe("高崎サッカー場（つくば市）の利用時間・休み・予約");
    expect(placeHeading({ ...known, closed: null, categorySlug: "sports" })).toBe("高崎サッカー場（つくば市）の利用時間・予約・料金");
    expect(placeHeading({ ...known, reservation: null, categorySlug: "sports" })).toBe("高崎サッカー場（つくば市）の利用時間・休み・料金");
    for (const categorySlug of ["library", null, undefined]) {
      expect(placeHeading({ ...known, categorySlug })).toBe("高崎サッカー場（つくば市）の利用時間・休み・料金");
    }
  });

  it("names what a park has instead of only its parking, without the number of courts or the fees, since people search the name of a park to learn what is there", () => {
    const park = { name: "大池公園", city: "つくば市", hours: null, parking: "yes" };
    expect(placeHeading({ ...park, facilities: "テニスコート2面（1面2時間530円）、野球場（2時間30分1,060円）" })).toBe("大池公園（つくば市）のテニスコート・野球場・駐車場");
    expect(placeHeading({ ...park, facilities: "テニスコート2面", parking: "no" })).toBe("大池公園（つくば市）のテニスコート");
    expect(placeHeading({ ...park, facilities: "展望塔（12歳以上100円、6〜11歳50円）", hours: "展望塔 9:00〜17:00", closed: "月曜日" })).toBe("大池公園（つくば市）の展望塔・駐車場");
  });

  it("keeps 駐車場 among the three words when a park has three facilities, since the page is already found by that word", () => {
    const facilities = "テニスコート8面（照明30分220円）、野球場、多目的広場";
    const park = { name: "茎崎運動公園", city: "つくば市", hours: null, facilities };
    expect(placeHeading({ ...park, parking: "yes" })).toBe("茎崎運動公園（つくば市）のテニスコート・野球場・駐車場");
    expect(placeHeading({ ...park, parking: "unknown" })).toBe("茎崎運動公園（つくば市）のテニスコート・野球場・多目的広場");
  });

  it("leaves the title of a park without a list of facilities as it was, which is every park of 守谷市 and the parks of つくば市 whose page has no such list", () => {
    for (const facilities of [undefined, null, " "]) {
      expect(placeHeading({ name: "松代公園", city: "つくば市", hours: null, parking: "yes", facilities })).toBe("松代公園（つくば市）の駐車場");
      expect(placeHeading({ name: "つつじ公園", city: "守谷市", hours: null, facilities })).toBe("つつじ公園（守谷市）");
    }
    expect(placePages).toContain('facilities: entity.category?.slug === "park" ? listedFacilities(entity.summary) : null,');
  });

  it("does not name 予約 when the page says that a usual visit needs no booking or takes none, since the title would send people to look for one", () => {
    const free = { ...place, name: "あしび野多目的広場", hours: null, fee: "無料", categorySlug: "sports" };
    for (const reservation of ["予約なしで使える", "予約不要", "席の予約は不要。一時利用もビジター会員の登録が必要", "予約はできない（先着順、10名程度）", "予約はいらない。受付で名前などを書く", "イベントのときだけ予約が必要", "イベントのときだけ、1週間前から当日までに電話で予約"]) {
      expect(placeHeading({ ...free, reservation })).toBe("あしび野多目的広場（つくば市）の料金");
      expect(placeDescription({ ...free, category: null, address: null, reservation })).toContain("予約：");
    }
    expect(placeHeading({ ...free, reservation: "一時利用は予約不要。月額会員は申し込みが必要" })).toBe("あしび野多目的広場（つくば市）の予約・料金");
  });

  it("promises nothing the page does not have", () => {
    expect(placeHeading({ ...place, hours: null, parking: "no" })).toBe("高崎サッカー場（つくば市）");
    expect(placeHeading({ name: "広場", city: null, hours: " " })).toBe("広場（つくば周辺）");
  });

  it("puts the next date in an event title, so events with the same name differ and a searcher sees whether it is still to come, with the year, since more than half of the searches that show an event name one, as in 「成人式 2027」", () => {
    const event = { name: "おはなし会", city: "つくば市" };
    expect(eventHeading({ ...event, startsOn: "2027-01-10", endsOn: "2027-01-10" })).toBe("おはなし会（つくば市・2027/1/10）");
    expect(eventHeading({ ...event, startsOn: "2026-12-10", endsOn: "2026-12-20", ended: true })).toBe("おはなし会（つくば市・2026/12/20終了）");
    expect(eventHeading({ ...event, startsOn: null, endsOn: null })).toBe("おはなし会（つくば市）");
  });

  it("writes the second year of a period only when it differs, to keep the title short", () => {
    const event = { name: "作品展", city: "つくば市" };
    expect(eventHeading({ ...event, startsOn: "2027-01-10", endsOn: "2027-02-01" })).toBe("作品展（つくば市・2027/1/10〜2/1）");
    expect(eventHeading({ ...event, startsOn: "2026-11-28", endsOn: "2027-02-26" })).toBe("作品展（つくば市・2026/11/28〜2027/2/26）");
  });

  it("does not repeat the year when the name already has it in the same digits, but does for an era name such as 令和9年, since people type 2027", () => {
    const period = { city: "つくば市", startsOn: "2026-11-28", endsOn: "2027-02-26" };
    expect(eventHeading({ ...period, name: "駅前イルミネーション2026" })).toBe("駅前イルミネーション2026（つくば市・11/28〜2/26）");
    expect(eventHeading({ name: "作品展２０２６", city: "つくば市", startsOn: "2026-12-10", endsOn: "2026-12-20", ended: true })).toBe("作品展２０２６（つくば市・12/20終了）");
    expect(eventHeading({ name: "令和9年二十歳の記念式典", city: "守谷市", startsOn: "2027-01-10", endsOn: "2027-01-10" })).toBe("令和9年二十歳の記念式典（守谷市・2027/1/10）");
  });

  it("keeps the years of a period of a year or more even when the name has the first one, since the months alone would read as a few weeks", () => {
    expect(eventHeading({ name: "企画展2026", city: "つくば市", startsOn: "2026-11-28", endsOn: "2027-12-26" })).toBe("企画展2026（つくば市・2026/11/28〜2027/12/26）");
  });
});

describe("structured data", () => {
  it("builds absolute URLs from SITE_URL", () => {
    vi.stubEnv("SITE_URL", "https://example.org/");
    expect(absoluteUrl("/events")).toBe("https://example.org/events");
  });

  it("escapes < so a name cannot close the script tag", () => {
    expect(serializeJsonLd({ name: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("numbers breadcrumb items from one and uses the current page for the last item", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    const data = breadcrumbJsonLd([{ label: "ホーム", href: "/" }, { label: "祭り" }], "/events/a");
    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "ホーム", item: "https://example.org/" },
      { "@type": "ListItem", position: 2, name: "祭り", item: "https://example.org/events/a" },
    ]);
  });

  const eventBase = {
    name: "祭り", path: "/events/a", description: "守谷市で開かれる「祭り」の開催情報。", eventStatus: "scheduled",
    venueName: "中央公民館", address: null, city: "守谷市", isFree: null, officialUrl: null,
  };
  const day = (starts_on: string, ends_on = starts_on, start_time: string | null = null, end_time: string | null = null) => ({
    starts_on, ends_on, start_time, end_time,
  });

  it("omits Event data when the date or place is unknown, as search engines require both", () => {
    expect(eventJsonLd({ ...eventBase, occurrences: [] })).toEqual([]);
    expect(eventJsonLd({ ...eventBase, venueName: null, city: null, occurrences: [day("2026-12-20")] })).toEqual([]);
  });

  it("emits one Event per occurrence, as Google asks for events held on several dates", () => {
    const data = eventJsonLd({ ...eventBase, occurrences: [day("2026-12-20"), day("2026-12-27")] });
    expect(data.map((d) => d.startDate)).toEqual(["2026-12-20", "2026-12-27"]);
    expect(new Set(data.map((d) => d.url)).size).toBe(1);
  });

  it("stops at ten occurrences so a weekly class does not flood the page", () => {
    const occurrences = Array.from({ length: 30 }, (_, i) => day(`2027-01-${String(i + 1).padStart(2, "0")}`));
    expect(eventJsonLd({ ...eventBase, occurrences })).toHaveLength(10);
  });

  it("writes times in Japan time and keeps a whole-day event as a date only", () => {
    const [timed, allDay] = eventJsonLd({
      ...eventBase,
      occurrences: [day("2026-12-20", "2026-12-20", "10:00:00", "15:30:00"), day("2026-12-21", "2026-12-23")],
    });
    expect(timed).toMatchObject({ startDate: "2026-12-20T10:00:00+09:00", endDate: "2026-12-20T15:30:00+09:00" });
    expect(allDay).toMatchObject({ startDate: "2026-12-21", endDate: "2026-12-23" });
  });

  it("ends an event over midnight on the next day, so its end is never before its start", () => {
    const [night] = eventJsonLd({
      name: "年越し", path: "/events/a", description: null, eventStatus: "scheduled", venueName: "会場", address: null, city: null, isFree: null, officialUrl: null,
      occurrences: [{ starts_on: "2026-12-31", ends_on: "2026-12-31", start_time: "19:00:00", end_time: "00:00:00" }],
    });
    expect(night).toMatchObject({ startDate: "2026-12-31T19:00:00+09:00", endDate: "2027-01-01T00:00:00+09:00" });
  });

  it("carries the page description, and leaves it out when there is none", () => {
    const [withText] = eventJsonLd({ ...eventBase, occurrences: [day("2026-12-20")] });
    expect(withText.description).toBe("守谷市で開かれる「祭り」の開催情報。");
    const [withoutText] = eventJsonLd({ ...eventBase, description: null, occurrences: [day("2026-12-20")] });
    expect(withoutText).not.toHaveProperty("description");
  });

  it("marks cancelled events and leaves out unknown fields", () => {
    const [data] = eventJsonLd({ ...eventBase, eventStatus: "cancelled", occurrences: [day("2026-12-20")] });
    expect(data.eventStatus).toBe("https://schema.org/EventCancelled");
    expect(data).not.toHaveProperty("isAccessibleForFree");
  });

  it("offers a free ticket only when the event is known to be free, since a paid fee is free text with no reliable price", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    const [free] = eventJsonLd({ ...eventBase, isFree: true, occurrences: [day("2026-12-20")] });
    expect(free.offers).toEqual({ "@type": "Offer", price: 0, priceCurrency: "JPY", availability: "https://schema.org/InStock", url: "https://example.org/events/a" });
    const [paid] = eventJsonLd({ ...eventBase, isFree: false, occurrences: [day("2026-12-20")] });
    expect(paid).not.toHaveProperty("offers");
    const [unknown] = eventJsonLd({ ...eventBase, isFree: null, occurrences: [day("2026-12-20")] });
    expect(unknown).not.toHaveProperty("offers");
  });

  it("offers nothing once the event is over, so the page does not advertise a ticket for a past day", () => {
    const [over] = eventJsonLd({ ...eventBase, isFree: true, over: true, occurrences: [day("2026-12-20")] });
    expect(over).not.toHaveProperty("offers");
    expect(over.isAccessibleForFree).toBe(true);
  });

  it("offers nothing for a cancelled event, so availability never contradicts the cancellation", () => {
    const [cancelled] = eventJsonLd({ ...eventBase, isFree: true, eventStatus: "cancelled", occurrences: [day("2026-12-20")] });
    expect(cancelled).not.toHaveProperty("offers");
  });

  it("marks ongoing and ended events as scheduled, since schema.org has no status for them and they were held as planned", () => {
    for (const eventStatus of ["scheduled", "ongoing", "ended"]) {
      const [data] = eventJsonLd({ ...eventBase, eventStatus, occurrences: [day("2026-12-20")] });
      expect(data.eventStatus).toBe("https://schema.org/EventScheduled");
    }
    const [postponed] = eventJsonLd({ ...eventBase, eventStatus: "postponed", occurrences: [day("2026-12-20")] });
    expect(postponed.eventStatus).toBe("https://schema.org/EventPostponed");
  });

  it("leaves out eventStatus when the status is unknown, rather than guessing that the event goes ahead", () => {
    const [data] = eventJsonLd({ ...eventBase, eventStatus: "unknown", occurrences: [day("2026-12-20")] });
    expect(data).not.toHaveProperty("eventStatus");
  });

  it("does not invent an organizer, a sale start or a paid price, because the data has none of them", () => {
    const [paid] = eventJsonLd({ ...eventBase, isFree: false, occurrences: [day("2026-12-20")] });
    expect(paid).not.toHaveProperty("organizer");
    expect(paid).not.toHaveProperty("offers");
    const [free] = eventJsonLd({ ...eventBase, isFree: true, occurrences: [day("2026-12-20")] });
    expect(free).not.toHaveProperty("organizer");
    expect(free.offers).not.toHaveProperty("validFrom");
  });

  it("never emits performer or image, even though Search Console keeps listing them as missing", () => {
    for (const eventStatus of ["scheduled", "ongoing", "ended", "cancelled", "postponed", "unknown"]) {
      const [data] = eventJsonLd({ ...eventBase, eventStatus, isFree: true, occurrences: [day("2026-12-20")] });
      expect(data).not.toHaveProperty("performer");
      expect(data).not.toHaveProperty("image");
    }
  });

  const placeBase = {
    name: "x", path: "/facilities/a", address: null, city: null, latitude: null, longitude: null, officialUrl: null,
    description: null, isFree: null,
  };

  it("chooses the schema type from the category and falls back to Place", () => {
    expect(placeJsonLd({ ...placeBase, categorySlug: "library" })["@type"]).toBe("Library");
    expect(placeJsonLd({ ...placeBase, categorySlug: "other" })["@type"]).toBe("Place");
    expect(placeJsonLd({ ...placeBase, categorySlug: "library" })).not.toHaveProperty("geo");
  });

  it("marks a coworking space as a business and a study room as a public building, since most study rooms are run by a city", () => {
    expect(placeJsonLd({ ...placeBase, categorySlug: "coworking" })["@type"]).toBe("LocalBusiness");
    expect(placeJsonLd({ ...placeBase, categorySlug: "study-room" })["@type"]).toBe("CivicStructure");
  });

  it("marks sightseeing and viewpoint spots as tourist attractions", () => {
    expect(placeJsonLd({ ...placeBase, categorySlug: "tourist" })["@type"]).toBe("TouristAttraction");
    expect(placeJsonLd({ ...placeBase, categorySlug: "viewpoint" })["@type"]).toBe("TouristAttraction");
  });

  it("carries the page description and whether entry is free, and leaves them out when unknown", () => {
    const data = placeJsonLd({ ...placeBase, categorySlug: "park", description: "つくば市の公園「x」の情報。", isFree: true });
    expect(data).toMatchObject({ description: "つくば市の公園「x」の情報。", isAccessibleForFree: true });
    const bare = placeJsonLd({ ...placeBase, categorySlug: "park" });
    expect(bare).not.toHaveProperty("description");
    expect(bare).not.toHaveProperty("isAccessibleForFree");
  });

  it("does not emit openingHours, because hours are stored as free text that does not fit the schema's format", () => {
    expect(placeJsonLd({ ...placeBase, categorySlug: "library", description: "利用時間：9時から17時" })).not.toHaveProperty("openingHours");
  });

  const pageBase = { path: "/events/a", name: "祭り（守谷市）", description: "説明", lastVerifiedAt: "2026-12-01T03:00:00Z" };

  it("describes the page with its last verified time and the sources it is based on, so answers can cite and date it", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    const data = webPageJsonLd({
      ...pageBase,
      sources: [{ name: "守谷市", url: "https://www.city.moriya.ibaraki.jp/event/1.html" }],
    });
    expect(data).toEqual({
      "@context": "https://schema.org",
      "@type": "WebPage",
      url: "https://example.org/events/a",
      name: "祭り（守谷市）",
      description: "説明",
      inLanguage: "ja",
      dateModified: "2026-12-01T03:00:00Z",
      isPartOf: { "@type": "WebSite", name: "つくばについて", url: "https://example.org/" },
      isBasedOn: [{ "@type": "CreativeWork", name: "守谷市", url: "https://www.city.moriya.ibaraki.jp/event/1.html" }],
    });
  });

  it("leaves out sources without a URL, and the date when the page was never verified", () => {
    const data = webPageJsonLd({ ...pageBase, lastVerifiedAt: null, sources: [{ name: "聞き取り", url: null }] });
    expect(data).not.toHaveProperty("dateModified");
    expect(data).not.toHaveProperty("isBasedOn");
  });

  it("names the site and its language on every page", () => {
    vi.stubEnv("SITE_URL", "https://example.org");
    expect(websiteJsonLd()).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "つくばについて",
      url: "https://example.org/",
      inLanguage: "ja",
    });
  });
});

describe("share previews", () => {
  it("gives list pages the site image and a large Twitter card", () => {
    const meta = listMetadata("/events", {}, "イベント", "説明");
    expect(meta.openGraph?.images).toEqual([{ url: "/og.png", width: 1200, height: 630, alt: "つくばについて" }]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: ["/og.png"] });
  });

  it("gives region pages the site image", () => {
    const meta = regionMetadata("/areas/tsukuba", "つくば市", "説明", true);
    expect(meta.openGraph?.images).toEqual([{ url: "/og.png", width: 1200, height: 630, alt: "つくばについて" }]);
    expect(meta.twitter).toMatchObject({ images: ["/og.png"] });
  });

  it("leaves images unset on detail pages so each route's opengraph-image and twitter-image files apply", () => {
    const meta = detailMetadata("/events/a", "祭り", "説明", false);
    expect(meta.openGraph).not.toHaveProperty("images");
    expect(meta.twitter).not.toHaveProperty("images");
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
  });
});
