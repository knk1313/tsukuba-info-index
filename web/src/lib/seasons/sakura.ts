import type { SeasonGuide, SeasonSpot } from "./types";

const TSUKUBA_LIST = { name: "つくば市「桜の名所」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/3/1/1001455.html" };
const TSUKUBA_CALENDAR = { name: "つくば市「つくばの花木カレンダー」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/3/2/1016193.html" };
const TSUCHIURA_LIST = { name: "土浦市「花・ハス等の紹介」", url: "https://www.city.tsuchiura.lg.jp/kanko-bunka-sports/kanko-matsuri-event/kanko/page001101.html" };
const TSUCHIURA_FESTIVAL = { name: "土浦市「市長記者会見（令和8年3月2日）」", url: "https://www.city.tsuchiura.lg.jp/shisei/shichonoheya/shichokishakaiken/r7/page022790.html" };
const TSUCHIURA_NEWS = { name: "土浦市「広報つちうら」2026年3月中旬号", url: null };
const TSUCHIURA_BLOOM = { name: "土浦市「公園内お花開花状況」", url: "https://www.city.tsuchiura.lg.jp/kasumigaurasogokoen/ohana-joho/koennai-kaika-jokyo/" };
const TSUCHIURA_KANKO = { name: "土浦市観光協会「花の見どころ」", url: "https://www.tsuchiura-kankou.jp/shizen/hana_midokoro/" };
const USHIKU_LIST = { name: "牛久市「市内の桜の名所一覧」", url: "https://www.city.ushiku.lg.jp/kanko-bunka-sports/kanko/miryoku-hasshin/ushiku-meisho/page002034.html" };
const SHIMOTSUMA_FESTIVAL = { name: "下妻市「第55回下妻砂沼桜まつり」", url: "https://www.city.shimotsuma.lg.jp/kanko-business-sangyo/event/event/page009024.html" };
const RYUGASAKI_LIST = { name: "龍ケ崎市「市内の桜 開花情報」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/kankokyokai/kankospot/park/kaikajyouhou.html" };
const TATSUNOKOYAMA = { name: "龍ケ崎市「2027たつのこやま桜まつり」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/kankokyokai/information/event/sakuramaturi.html" };
const TORIDE_KAWAZU = { name: "取手市「令和7年の市庁舎河津桜開花情報」", url: "https://www.city.toride.ibaraki.jp/miryoku/bunkakatsudo/kanko/oshirase/kawazuzakura2025.html" };

const USUAL = "3月下旬〜4月上旬";
const TSUCHIURA_NIGHT = "2026年は18:00〜22:00（咲いている間）";

const TSUKUBA: SeasonSpot[] = [
  {
    id: "hojo-oike", name: "北条大池", city: "tsukuba", address: "つくば市北条1477-1",
    lead: "池のまわりに桜が並び、水面に桜と筑波山が映ります。",
    facts: [
      { term: "本数", value: "250本（県の2015年の案内）" },
      { term: "見ごろ", value: USUAL },
      { term: "駐車場", value: "150台（大池公園）" },
    ],
    official: TSUKUBA_LIST,
    sources: [TSUKUBA_CALENDAR, { name: "つくば市「大池公園」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/kensetsubukoen_shisetsuka/gyomuannai/6/1/1002806.html" }, { name: "茨城県「北条大池の桜」", url: "https://www.pref.ibaraki.jp/bugai/koho/kenmin/download/hojyouooike.html" }],
    detail: "/spots/13490722ac",
  },
  {
    id: "norin-sakura-dori", name: "農林さくら通り", city: "tsukuba", address: null,
    lead: "観音台の農林研究団地を通る、約1.5kmの桜並木です。ソメイヨシノのほかに八重桜もあります。",
    facts: [{ term: "見ごろ", value: USUAL }],
    official: TSUKUBA_LIST, sources: [TSUKUBA_CALENDAR],
  },
  {
    id: "expo-park", name: "科学万博記念公園", city: "tsukuba", address: "つくば市御幸が丘6",
    lead: "科学万博の跡にある広い公園で、たくさんのソメイヨシノが咲きます。",
    facts: [{ term: "見ごろ", value: USUAL }, { term: "駐車場", value: "105台" }],
    official: TSUKUBA_LIST,
    sources: [TSUKUBA_CALENDAR, { name: "つくば市「科学万博記念公園」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/kensetsubukoen_shisetsuka/gyomuannai/6/1/1002809.html" }],
    detail: "/spots/9b8e6e20f8",
  },
  {
    id: "gakuen-no-mori-park", name: "学園の杜公園", city: "tsukuba", address: null,
    lead: "研究学園駅から歩いて行ける、花見に人気の公園です。",
    facts: [],
    official: TSUKUBA_LIST, sources: [], detail: "/spots/fb95bf5586",
  },
  {
    id: "rinrin-road", name: "つくば霞ヶ浦りんりんロード（北条地区）", city: "tsukuba", address: null,
    lead: "昔の筑波鉄道の跡のサイクリングロードで、桜のトンネルの中を走れます。",
    facts: [{ term: "見ごろ", value: USUAL }],
    official: TSUKUBA_LIST, sources: [TSUKUBA_CALENDAR],
  },
  {
    id: "tsukubasan", name: "筑波山の山桜", city: "tsukuba", address: null,
    lead: "筑波山梅林の付近と、山を通るパープルラインで山桜を見られます。",
    facts: [{ term: "見ごろ", value: "4月上旬〜中旬" }],
    official: { name: "つくば市「つくば市内の春のおすすめスポットのご紹介」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/2/28221.html" },
    sources: [],
  },
  {
    id: "hokyosan", name: "宝篋山の山桜", city: "tsukuba", address: "つくば市小田4544",
    lead: "小田休憩所から登る低い山で、春は山桜のほかに椿やコブシも咲きます。住所は小田休憩所のものです。",
    facts: [
      { term: "見ごろ", value: `${USUAL}（2021年版の花木カレンダー）` },
      { term: "駐車場", value: "約70台、無料" },
    ],
    official: { name: "つくば市「宝篋山」", url: "https://www.city.tsukuba.lg.jp/soshikikarasagasu/keizaibukankosuishinka/gyomuannai/3/1/1001454.html" },
    sources: [TSUKUBA_CALENDAR],
  },
];

const TSUCHIURA: SeasonSpot[] = [
  {
    id: "sakuragawa", name: "桜川堤", city: "tsuchiura", address: null,
    lead: "霞ヶ浦の河口付近から虫掛の方まで、川沿いの道にソメイヨシノが続きます。",
    facts: [{ term: "本数", value: "約500本" }, { term: "夜桜", value: TSUCHIURA_NIGHT }],
    official: TSUCHIURA_LIST, sources: [TSUCHIURA_FESTIVAL, TSUCHIURA_NEWS, TSUCHIURA_KANKO],
  },
  {
    id: "shinkawa", name: "新川堤", city: "tsuchiura", address: null,
    lead: "真鍋地区の川で、枝が水面にかぶさって桜のトンネルになります。",
    facts: [{ term: "本数", value: "約200本" }, { term: "夜桜", value: TSUCHIURA_NIGHT }],
    official: TSUCHIURA_LIST, sources: [TSUCHIURA_FESTIVAL, TSUCHIURA_NEWS, TSUCHIURA_KANKO],
  },
  {
    id: "kijo-park", name: "亀城公園", city: "tsuchiura", address: "土浦市中央一丁目13",
    lead: "土浦城の跡の公園で、櫓や堀と一緒に桜を見られます。",
    facts: [{ term: "本数", value: "約70本" }, { term: "夜桜", value: TSUCHIURA_NIGHT }],
    official: TSUCHIURA_LIST, sources: [TSUCHIURA_FESTIVAL, TSUCHIURA_NEWS, TSUCHIURA_KANKO],
  },
  {
    id: "otsutonuma-park", name: "乙戸沼公園", city: "tsuchiura", address: "土浦市中村西根50-10",
    lead: "沼のまわりにソメイヨシノと八重桜があり、本数は市内でも多い公園です。",
    facts: [{ term: "本数", value: "約900本" }, { term: "夜桜", value: TSUCHIURA_NIGHT }, { term: "駐車場", value: "あり（8:30〜22:00）" }],
    official: TSUCHIURA_LIST,
    sources: [TSUCHIURA_FESTIVAL, TSUCHIURA_NEWS, TSUCHIURA_KANKO, { name: "土浦市「乙戸沼公園」", url: "https://www.city.tsuchiura.lg.jp/kankyo-kotsu-machizukuri/koen/koenichiran/page000786.html" }],
  },
  {
    id: "kasumigaura-park", name: "霞ヶ浦総合公園", city: "tsuchiura", address: "土浦市大岩田145",
    lead: "河津桜、枝垂れ桜、ソメイヨシノ、八重桜が順に咲き、2月下旬から4月中旬まで、時期を変えて楽しめます。",
    facts: [{ term: "見ごろ", value: "2026年は、河津桜が2/27、枝垂れ桜が3/27、ソメイヨシノが4/1に満開" }, { term: "交通", value: "土浦駅西口からバスで「大岩田二区」下車" }],
    official: TSUCHIURA_BLOOM, sources: [TSUCHIURA_LIST],
  },
  {
    id: "ryugamine", name: "竜ヶ峰", city: "tsuchiura", address: "土浦市永井987",
    lead: "市の北部にある道で、両側の桜がトンネルになります。",
    facts: [{ term: "本数", value: "約700本" }],
    official: TSUCHIURA_LIST, sources: [{ name: "土浦市観光協会「観光スポット」", url: "https://www.tsuchiura-kankou.jp/shizen/kanko_spot/" }],
  },
  {
    id: "manabe-school", name: "真鍋小学校", city: "tsuchiura", address: "土浦市真鍋四丁目3-1",
    lead: "校庭に、県の天然記念物のソメイヨシノの大木が5本あります。小学校なので、入れる日を市や観光協会の案内で確かめてから出かけてください。",
    facts: [{ term: "本数", value: "5本" }],
    official: TSUCHIURA_LIST,
    sources: [{ name: "茨城県教育委員会「真鍋のサクラ」", url: "https://kyoiku.pref.ibaraki.jp/bunkazai/ken-94/" }],
  },
  {
    id: "jinguji", name: "神宮寺", city: "tsuchiura", address: "土浦市藤沢1535",
    lead: "寺の入口に、淡い紅色の枝垂れ桜が咲きます。",
    facts: [],
    official: TSUCHIURA_LIST, sources: [],
  },
  {
    id: "kandatsu-park", name: "神立公園", city: "tsuchiura", address: "土浦市北神立町3",
    lead: "枝ぶりのよい大きな桜の下を散歩できる、市が穴場と紹介する公園です。",
    facts: [],
    official: TSUCHIURA_LIST, sources: [],
  },
];

const MORIYA: SeasonSpot[] = [
  {
    id: "tatsuzawa-park", name: "立沢公園", city: "moriya", address: "守谷市久保ケ丘一丁目21番",
    lead: "芝生の広場を桜が囲む、市内でも知られた花見の公園です。",
    facts: [{ term: "本数", value: "100本以上" }],
    official: { name: "守谷市「立沢公園」", url: "https://www.city.moriya.ibaraki.jp/citypromotion/media/1010362/1011037/1011039.html" },
    sources: [{ name: "守谷市「立沢公園」（施設の案内）", url: "https://www.city.moriya.ibaraki.jp/shisetsu/sports/1004286/1004287/1004288/1004289.html" }], detail: "/spots/85543b1ea9",
  },
  {
    id: "keyakidai-park", name: "けやき台公園", city: "moriya", address: null,
    lead: "春は桜が咲き、お弁当を食べに来る人でにぎわいます。",
    facts: [],
    official: { name: "守谷市「けやき台公園」", url: "https://www.city.moriya.ibaraki.jp/citypromotion/media/1010362/1011037/1011419.html" },
    sources: [], detail: "/spots/2ae4015f53",
  },
];

const TORIDE: SeasonSpot[] = [
  {
    id: "sakuraso", name: "老人福祉センターさくら荘", city: "toride", address: "取手市岡1025",
    lead: "ソメイヨシノの並木が、開花に合わせてライトアップされます。",
    facts: [
      { term: "本数", value: "約80本" },
      { term: "夜桜", value: "2026年は3月下旬〜4月上旬の約2週間、18:00〜21:00" },
      { term: "駐車場", value: "約40台" },
      { term: "交通", value: "ゆめみ野駅から徒歩約20分" },
    ],
    official: { name: "取手市「さくらライトアップを開催します」", url: "https://www.city.toride.ibaraki.jp/sanshin/bunkakatsudo/kanko/oshirase/07sakuralightup.html" },
    sources: [{ name: "取手市「春の風景が絶妙！」", url: "https://zetsumyo.city.toride.ibaraki.jp/enjoy/springscenery/" }],
  },
  {
    id: "toride-city-hall", name: "取手市役所の河津桜", city: "toride", address: "取手市寺田5139",
    lead: "議会棟の裏の土手に、ソメイヨシノより早く咲く河津桜があります。",
    facts: [{ term: "本数", value: "14本" }, { term: "見ごろ", value: "2025年は3/13に満開" }],
    official: TORIDE_KAWAZU, sources: [],
  },
];

const JOSO: SeasonSpot[] = [
  {
    id: "yoshino-park", name: "吉野公園", city: "joso", address: "常総市上蛇町1863",
    lead: "へら鮒の釣り場がある公園で、桜の名所としても知られています。",
    facts: [
      { term: "見ごろ", value: "4月上旬" },
      { term: "時間", value: "4〜9月は5:30〜16:30、10〜3月は6:30〜15:30" },
      { term: "休み", value: "木曜（休日は開園）" },
      { term: "交通", value: "三妻駅から徒歩25分" },
    ],
    official: { name: "常総市「吉野公園」", url: "https://www.city.joso.lg.jp/kankou_ijyu/spot/page001930.html" },
    sources: [{ name: "常総市観光物産協会「吉野公園」", url: "https://www.joso-kankou.com/play/page000049.html" }],
  },
  {
    id: "kinu-park", name: "きぬ総合公園", city: "joso", address: "常総市坂手町3552",
    lead: "冬は白鳥が来る自然の多い公園で、春は桜が咲きます。",
    facts: [{ term: "駐車場", value: "あり" }, { term: "交通", value: "水海道駅から車で10分" }],
    official: { name: "常総市観光物産協会「きぬ総合公園」", url: "https://www.joso-kankou.com/play/page000121.html" },
    sources: [],
  },
];

const AMI: SeasonSpot[] = [
  {
    id: "ami-sports-park", name: "阿見町総合運動公園「桜の森」", city: "ami", address: "阿見町吉原52-3",
    lead: "ソメイヨシノや八重桜が咲く「桜の森」という一角があります。",
    facts: [],
    official: { name: "阿見町「ロケ地案内（公園・農園）」", url: "https://www.town.ami.lg.jp/promotion/0000009890.html" },
    sources: [],
  },
];

const USHIKU: SeasonSpot[] = [
  {
    id: "ushiku-chateau", name: "牛久シャトー", city: "ushiku", address: "牛久市中央3-20-1",
    lead: "明治時代にできたワイン醸造場の敷地に、桜が咲きます。",
    facts: [
      { term: "本数", value: "約250本" },
      { term: "夜桜", value: "2026年は3/20〜4/12の桜の催しに合わせてライトアップ" },
      { term: "駐車場", value: "一般280台" },
    ],
    official: USHIKU_LIST, sources: [
      { name: "牛久市「広報うしく」2026年3月15日号", url: "https://www.city.ushiku.lg.jp/data/doc/1773205076_doc_144_0.pdf" },
      { name: "文化遺産オンライン「シャトーカミヤ旧醸造場施設」", url: "https://online.bunka.go.jp/db/heritages/detail/149411" },
    ],
  },
  {
    id: "inarigawa", name: "稲荷川外堤と観光アヤメ園", city: "ushiku", address: "牛久市城中町2831-1",
    lead: "川の堤とアヤメ園の桜で、どちらもアヤメ園の駐車場を使います。住所はアヤメ園のものです。",
    facts: [{ term: "本数", value: "外堤が約100本、アヤメ園が約20本" }, { term: "駐車場", value: "43台（アヤメ園）" }],
    official: USHIKU_LIST, sources: [],
  },
  {
    id: "hitachino-sakura-park", name: "ひたち野さくら公園", city: "ushiku", address: "牛久市ひたち野東5-32",
    lead: "ひたち野うしく駅の近くで桜を見られる公園です。",
    facts: [{ term: "本数", value: "約100本" }, { term: "駐車場", value: "なし。駅のまわりの有料駐車場を使います" }],
    official: USHIKU_LIST, sources: [],
  },
  {
    id: "ushiku-sports-park", name: "茨城トヨタ スポーツパークうしく（牛久運動公園）", city: "ushiku", address: "牛久市下根町1400",
    lead: "運動公園の中で桜を見られます。",
    facts: [{ term: "本数", value: "約100本" }, { term: "駐車場", value: "450台" }],
    official: USHIKU_LIST, sources: [],
  },
  {
    id: "kamiike-park", name: "上池親水公園", city: "ushiku", address: "牛久市下根町・岡見町",
    lead: "下根町と岡見町にまたがる公園に桜があります。",
    facts: [{ term: "本数", value: "約50本" }, { term: "駐車場", value: "20台" }],
    official: USHIKU_LIST, sources: [],
  },
  {
    id: "ushiku-daibutsu", name: "牛久大仏", city: "ushiku", address: "牛久市久野町2083",
    lead: "園内のほか、まわりの道にも桜が並びます。",
    facts: [
      { term: "本数", value: "園内が約120本、街路が約300本" },
      { term: "見ごろ", value: "4月上旬〜中旬過ぎ（芝桜と合わせた目安）" },
      { term: "駐車場", value: "一般800台" },
    ],
    official: { name: "牛久大仏「浄土庭園」", url: "https://daibutu.net/teien.html" },
    sources: [USHIKU_LIST],
  },
];

const SHIMOTSUMA: SeasonSpot[] = [
  {
    id: "sanuma", name: "砂沼の遊歩道", city: "shimotsuma", address: null,
    lead: "一周約6kmの遊歩道沿いに桜があります。伐採で本数は最盛期より減り、市は植樹に向けた土の整備を始めています。",
    facts: [
      { term: "見ごろ", value: USUAL },
      { term: "夜桜", value: "2026年は3/20〜4/10の日没〜22:00に、南岸であんどんを点灯" },
    ],
    official: { name: "下妻市「砂沼の桜再生プロジェクト」", url: "https://www.city.shimotsuma.lg.jp/shogaigakushu-bunka-sports/park/sanumakoikikoen/page009450.html" },
    sources: [SHIMOTSUMA_FESTIVAL, { name: "下妻市観光協会「花のみどころ」", url: "https://www.shimotsuma-kankou.jp/model-course/page000018.html" }],
  },
  {
    id: "kanoen", name: "観桜苑", city: "shimotsuma", address: "下妻市下妻丙175",
    lead: "砂沼広域公園の中で、約50種類の桜を見くらべられます。",
    facts: [
      { term: "本数", value: "約350本（市の2013年の案内）" },
      { term: "見ごろ", value: USUAL },
      { term: "駐車場", value: "普通車43台" },
      { term: "交通", value: "下妻駅から徒歩約10分" },
    ],
    official: { name: "下妻市「観桜苑」", url: "https://www.city.shimotsuma.lg.jp/shogaigakushu-bunka-sports/park/sanumakoikikoen/page000552.html" },
    sources: [{ name: "下妻市観光協会「観桜苑」", url: "https://www.shimotsuma-kankou.jp/section.php?type=3&mode=detail&code=212" }],
  },
  {
    id: "daiho", name: "大宝八幡宮", city: "shimotsuma", address: "下妻市大宝667",
    lead: "境内の桜のうち、枝垂れ桜は一足早く咲きます。",
    facts: [
      { term: "夜桜", value: "2025年は18:00ごろ〜22:00ごろにライトアップ" },
      { term: "駐車場", value: "あり、無料" },
      { term: "交通", value: "大宝駅から徒歩3分" },
    ],
    official: { name: "大宝八幡宮「最新情報」", url: "https://www.daiho.or.jp/news/news-i592-u1.html" },
    sources: [{ name: "大宝八幡宮「交通アクセス」", url: "https://www.daiho.or.jp/traffic.html" }, { name: "大宝八幡宮「フォトギャラリー」", url: "https://www.daiho.or.jp/photo-gallery.html" }],
  },
  {
    id: "kokaigawa-park", name: "ホーミックふれあい公園（小貝川ふれあい公園）", city: "shimotsuma", address: "下妻市堀篭1650-1",
    lead: "小貝川の堤防で、桜と菜の花を一緒に見られます。",
    facts: [{ term: "見ごろ", value: "3月下旬" }, { term: "交通", value: "「比毛」バス停で下車" }],
    official: { name: "下妻市観光協会「ホーミックふれあい公園」", url: "https://www.shimotsuma-kankou.jp/section.php?type=0&mode=detail&code=201" },
    sources: [{ name: "下妻市観光協会「ロケ地 小貝川ふれあい公園」", url: "https://www.shimotsuma-kankou.jp/fc/library/page000189.html" }],
  },
];

const RYUGASAKI: SeasonSpot[] = [
  {
    id: "hannyain", name: "般若院のシダレザクラ", city: "ryugasaki", address: "龍ケ崎市根町3341",
    lead: "本堂の裏に立つ、樹齢500年以上と推定される県の天然記念物です。2025年は、龍ヶ岡公園のソメイヨシノより1週間早く満開になりました。",
    facts: [
      { term: "見ごろ", value: "2025年は3/26に満開" },
      { term: "夜桜", value: "2026年は18:00〜20:00（4/2で終了）" },
      { term: "交通", value: "竜ヶ崎駅から徒歩約15分" },
    ],
    official: RYUGASAKI_LIST,
    sources: [{ name: "龍ケ崎市「龍ケ崎のシダレザクラ」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/bunka/bunkazai/2013081500701.html" }],
  },
  {
    id: "ryugaoka-park", name: "龍ヶ岡公園（たつのこやま）", city: "ryugasaki", address: "龍ケ崎市中里3-1",
    lead: "道路沿いと、公園の隣の破竹川沿いに、ソメイヨシノが並びます。",
    facts: [
      { term: "本数", value: "約500本" },
      { term: "見ごろ", value: "2025年は4/2に満開" },
      { term: "駐車場", value: "あり" },
      { term: "交通", value: "龍ケ崎市駅東口からバスで終点「総合運動公園」下車" },
    ],
    official: RYUGASAKI_LIST, sources: [TATSUNOKOYAMA],
  },
  {
    id: "forest-park", name: "森林公園（アドベンチャーバレー龍ケ崎）", city: "ryugasaki", address: "龍ケ崎市泉町1966",
    lead: "2025年に新しくなった公園で、子ども連れの花見に人気です。",
    facts: [{ term: "本数", value: "約200本" }, { term: "見ごろ", value: "2025年は4/2に満開" }, { term: "駐車場", value: "あり" }],
    official: RYUGASAKI_LIST, sources: [],
  },
  {
    id: "furusato-park", name: "ふるさとふれあい公園", city: "ryugasaki", address: "龍ケ崎市高須町4145",
    lead: "旧小貝川のほとりの公園で、芝生の広場にたくさんの桜が咲きます。",
    facts: [{ term: "見ごろ", value: "2025年は4/4に満開" }, { term: "駐車場", value: "あり" }],
    official: RYUGASAKI_LIST, sources: [],
  },
  {
    id: "kitaryudai-park", name: "北竜台公園", city: "ryugasaki", address: "龍ケ崎市小柴1-10-4",
    lead: "公園のまわりを桜が囲みます。",
    facts: [{ term: "本数", value: "200本あまり" }, { term: "駐車場", value: "あり" }],
    official: { name: "龍ケ崎市「北竜台公園」", url: "https://www.city.ryugasaki.ibaraki.jp/kanko/filmcommission/locationlibrary/park/2013091800310.html" },
    sources: [{ name: "龍ケ崎市「北竜台公園の魅力向上に向けた市場調査」", url: "https://www.city.ryugasaki.ibaraki.jp/jigyosha/toshiseibi/keikaku/hokuryudai-park.html" }],
  },
];

const SPOTS = [...TSUKUBA, ...TSUCHIURA, ...MORIYA, ...TORIDE, ...JOSO, ...AMI, ...USHIKU, ...SHIMOTSUMA, ...RYUGASAKI];

const HEADING = `つくば周辺の桜の名所${SPOTS.length}か所と見ごろ`;
const TITLE = `つくば周辺（土浦・牛久など）の桜の名所${SPOTS.length}か所｜見ごろ・夜桜・駐車場`;

export const SAKURA: SeasonGuide = {
  slug: "sakura",
  flower: "桜",
  linkLabel: "桜の名所",
  blooms: { text: "2月下旬〜4月中旬", from: "02-20", to: "04-20" },
  heading: { withFestival: null, plain: HEADING },
  title: { withFestival: null, plain: TITLE },
  description: `つくば市、土浦市、牛久市、守谷市など9市町の桜の名所${SPOTS.length}か所の本数、見ごろ、ライトアップ、駐車場を、公式の案内で確かめて載せています。桜まつりの日程と、咲く順番もわかります。`,
  lead: "つくば市と周辺の市町村の桜を、咲く順番、夜桜、駐車場から選べるようにまとめました。市や施設の案内で確かめたことだけを載せています。",
  promoted: { from: "02-15", to: "04-20" },
  eventWords: ["桜まつり", "さくらまつり", "桜祭り"],
  checkedAt: "2026-12-28T09:00:00+09:00",
  festivals: [
    {
      name: "たつのこやま桜まつり", place: "龍ヶ岡公園（龍ケ崎市）",
      next: { startsOn: "2027-03-27", endsOn: "2027-03-27" }, last: { startsOn: "2026-03-28", endsOn: "2026-03-28" },
      official: TATSUNOKOYAMA,
      facts: [{ term: "時間", value: "10:00〜15:00" }],
    },
    {
      name: "土浦桜まつり", place: "桜川堤、新川堤、亀城公園、乙戸沼公園など（土浦市）",
      next: null, last: { startsOn: "2026-03-20", endsOn: "2026-04-12" }, official: TSUCHIURA_FESTIVAL, facts: [],
    },
    {
      name: "下妻砂沼桜まつり", place: "観桜苑、さん歩の駅サン・SUNさぬま（下妻市）",
      next: null, last: { startsOn: "2026-04-05", endsOn: "2026-04-05" }, official: SHIMOTSUMA_FESTIVAL, facts: [],
    },
  ],
  tables: [
    {
      first: true,
      heading: "咲く順番と、見られる場所",
      note: "ソメイヨシノの前後にも桜を見られます。時期は、下の名所ごとの案内と記録からまとめました。気象庁がさくらを観測しているのは県内では水戸だけで、平年の開花は3月30日、満開は4月6日です。",
      columns: { label: "種類", when: "時期", where: "場所" },
      rows: [
        { label: "河津桜", when: "2月下旬〜3月中旬", where: "霞ヶ浦総合公園、取手市役所" },
        { label: "枝垂れ桜", when: "3月下旬〜4月上旬", where: "般若院、大宝八幡宮、霞ヶ浦総合公園など" },
        { label: "ソメイヨシノ", when: "3月下旬〜4月上旬", where: "北条大池、桜川堤、龍ヶ岡公園など" },
        { label: "山桜", when: "3月下旬〜4月中旬", where: "宝篋山、筑波山" },
        { label: "八重桜", when: "4月中旬", where: "霞ヶ浦総合公園、乙戸沼公園" },
      ],
      source: { name: "水戸地方気象台「生物季節観測」", url: "https://www.data.jma.go.jp/mito/seibutsu/seibutsu.html" },
    },
  ],
  spots: SPOTS,
};
