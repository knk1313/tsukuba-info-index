import type { SeasonGuide } from "./types";

const MOUNTAIN_ACCESS = { name: "つくば市「筑波山への交通案内（アクセス）」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/3/3/1001419.html" };
const FESTIVAL_SITE = { name: "筑波山梅まつり実行委員会「第54回筑波山梅まつり」", url: "https://umematsuri.jp/" };

export const UME: SeasonGuide = {
  slug: "ume",
  flower: "梅",
  linkLabel: "梅の名所",
  blooms: { text: "2月〜3月", from: "02-01", to: "03-31" },
  heading: { withFestival: "筑波山梅まつり2027の日程と、つくば周辺の梅の名所", plain: "つくば周辺の梅の名所と見ごろ" },
  title: { withFestival: "筑波山梅まつり2027（2/6〜3/7）とつくば周辺の梅の名所", plain: "つくば周辺の梅の名所と見ごろ" },
  description:
    "筑波山梅まつりの日程、見ごろ、駐車場、バスと、つくば市・土浦市・龍ケ崎市で梅を見られる公園をまとめました。市や主催者の公式の案内へ進めます。",
  lead: "約1,000本が咲く筑波山梅林と、近くで梅を見られる公園をまとめました。市や主催者の案内で確かめたことだけを載せています。",
  promoted: { from: "01-01", to: "03-15" },
  eventWords: ["梅まつり"],
  checkedAt: "2026-12-28T09:00:00+09:00",
  festivals: [
    {
      name: "筑波山梅まつり",
      place: "筑波山梅林（つくば市沼田）",
      next: { startsOn: "2027-02-06", endsOn: "2027-03-07" },
      last: { startsOn: "2026-02-07", endsOn: "2026-03-15" },
      official: FESTIVAL_SITE,
      facts: [
        { term: "見ごろ", value: "2026年は2月下旬〜3月上旬の見込みと県が案内しました。早咲きは1月下旬から咲くものがあります。花の進み具合で会期が変わることがあります" },
        { term: "催し", value: "2/20(土)・21(日) お酒のマルシェ、2/27(土) 着物の撮影体験、3/6(土) 筑波山地域ジオパークの日" },
        { term: "規制", value: "期間中の9時〜16時は、会場の中を通る林道に車で入れません（主催者の2026年12月の案内）" },
        { term: "運休", value: "筑波山ケーブルカーは2027/1/12(火)〜2/19(金)が車両の入れ替えで運休です" },
      ],
    },
  ],
  tables: [
    {
      heading: "霞ヶ浦総合公園で咲いた日の記録",
      note: "土浦市が公園の花を見た日の記録です。その年にいちばん早く咲いた日とは限りません。",
      columns: { label: "年", when: "日", where: "ようす" },
      rows: [
        { label: "2026年", when: "2/19", where: "咲き始め" },
        { label: "2026年", when: "2/27", where: "園内の各所で開花" },
        { label: "2026年", when: "3/19", where: "紅梅が満開（遊具広場の近く）" },
        { label: "2025年", when: "2/13", where: "園内の各所で咲き始め" },
        { label: "2025年", when: "3/7", where: "園内の各所で見られる" },
        { label: "2024年", when: "2月上旬", where: "紅梅が咲き始め" },
        { label: "2024年", when: "2/24", where: "白梅が開花" },
      ],
      source: { name: "土浦市「公園内お花開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/" },
    },
  ],
  spots: [
    {
      id: "tsukubasan-bairin",
      name: "筑波山梅林",
      city: "tsukuba",
      address: "つくば市沼田",
      lead: "筑波山の中腹にある、広さ4.5ヘクタールの梅林です。白梅、紅梅、緑がく梅など約30品種が植えられています。",
      facts: [
        { term: "本数", value: "約1,000本" },
        { term: "見ごろ", value: "2月下旬〜3月上旬（2026年の県の見込み）" },
        { term: "交通", value: "つくば駅から筑波山シャトルバスで約36分の「筑波山神社入口」から徒歩10分" },
        { term: "駐車場", value: "市営の第1（210台）、第3（138台）、第4（97台）。普通車500円の前払いで、現金だけです。混む時期は朝8時ごろから満車になります" },
      ],
      official: { name: "つくば市「筑波山梅林」", url: "https://www.city.tsukuba.lg.jp/tourism/27501.html" },
      sources: [
        MOUNTAIN_ACCESS,
        { name: "つくば市「筑波山の渋滞・混雑情報」", url: "https://www.city.tsukuba.lg.jp/tourism/tsukubasan/13717.html" },
        { name: "茨城県「いばらきの梅満喫特集2026」", url: "https://www.pref.ibaraki.jp/bugai/koho/kenmin/syun/20260205.html" },
        { name: "茨城県「筑波山梅林」", url: "https://www.pref.ibaraki.jp/bugai/koho/kenmin/download/tukubasanbairin.html" },
        { name: "つくばエクスプレス「筑波山きっぷ」", url: "https://www.mir.co.jp/service/otoku/tukubasan.html" },
      ],
    },
    {
      id: "baien-park",
      name: "梅園公園",
      city: "tsukuba",
      address: "つくば市梅園2-29",
      lead: "春に一面に梅の花が咲く公園で、広場や松林もあります。市の花木カレンダーで、筑波山梅林と並んで梅の名所に挙げられています。",
      facts: [
        { term: "見ごろ", value: "2月中旬〜3月下旬（市の花木カレンダー、2021年版）" },
        { term: "駐車場", value: "なし" },
      ],
      official: { name: "つくば市「梅園公園」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/kensetsubukoen_shisetsuka/gyomuannai/6/1/1002804.html" },
      sources: [{ name: "つくば市「つくばの花木カレンダー」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/3/2/1016193.html" }],
      detail: "/spots/3ab2630295",
    },
    {
      id: "kasumigaura-park",
      name: "霞ヶ浦総合公園",
      city: "tsuchiura",
      address: "土浦市大岩田145",
      lead: "霞ヶ浦のそばの広い公園で、園内のあちこちに白梅と紅梅があります。早咲きの河津桜も近い時期に咲きます。",
      facts: [
        { term: "見ごろ", value: "2月上旬〜3月中旬に咲いています（2024〜2026年の市の記録）" },
        { term: "交通", value: "土浦駅西口からバスで「大岩田二区」下車" },
      ],
      official: { name: "土浦市「公園内お花開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/" },
      sources: [
        { name: "土浦市「令和8年公園内花木の開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/page022710.html" },
        { name: "土浦市「令和7年公園内開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/page020051.html" },
        { name: "土浦市「令和6年公園内開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/page010909.html" },
        { name: "土浦市「交通案内」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/page001066.html" },
      ],
    },
    {
      id: "kitaryudai-park",
      name: "北竜台公園",
      city: "ryugasaki",
      address: "龍ケ崎市小柴1-10-4",
      lead: "県道の下をくぐった先に、菖蒲の池と並んで梅園がある公園です。",
      facts: [{ term: "駐車場", value: "あり" }],
      official: { name: "龍ケ崎市「大型公園」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/kankokyokai/kankospot/park/2013091801386.html" },
      sources: [
        { name: "龍ケ崎市「北竜台公園」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/filmcommission/locationlibrary/park/2013091800310.html" },
        { name: "龍ケ崎市「北竜台公園の魅力向上に向けた市場調査」", url: "https://www.city.ryugasaki.ibaraki.jp/jigyosha/toshiseibi/keikaku/hokuryudai-park.html" },
      ],
    },
  ],
};
