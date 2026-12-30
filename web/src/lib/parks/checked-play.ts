import { PARK_FEATURES, type Park } from "./parks";

export interface Evidence {
  kind: "page" | "plan-item" | "plan-type" | "list-2018";
  words: string;
  url: string;
}

interface CheckedPlay {
  id: string;
  name: string;
  playground: readonly Evidence[];
  sandbox?: readonly Evidence[];
}

const CITY = "https://www.city.tsukuba.lg.jp";
export const PLAN_URL = `${CITY}/kankobunka/kouen/1001696.html`;
export const LIST_2018_URL = `${CITY}/kosodatenavi/1005668/1004978.html`;

const planItem = (words: string): Evidence => ({ kind: "plan-item", words, url: PLAN_URL });
const planType: Evidence = { kind: "plan-type", words: "遊具", url: PLAN_URL };
const list2018 = (words: string): Evidence => ({ kind: "list-2018", words, url: LIST_2018_URL });
const cityPage = (page: number, words: string): Evidence => ({ kind: "page", words, url: `${CITY}/shisetsu/kouensports/kouen/${page}.html` });
const inclusivePage = (words: string): Evidence => ({ kind: "page", words, url: `${CITY}/kankobunka/kouen/14712.html` });
const sandboxInPlan = planItem("遊戯施設 砂場");

export const CHECKED_PLAY: readonly CheckedPlay[] = [
  { id: "c56ab83f7a", name: "さくら運動公園", playground: [planItem("滑り台、ターザンロープ"), cityPage(1002815, "遊具の広場があります")], sandbox: [sandboxInPlan] },
  { id: "3920e976ab", name: "茎崎運動公園", playground: [planItem("木製遊具、ロープウェイ")], sandbox: [sandboxInPlan] },
  { id: "13490722ac", name: "大池公園", playground: [planItem("シーソー、ブランコ")], sandbox: [sandboxInPlan] },
  {
    id: "22c953b94d",
    name: "花畑近隣公園",
    playground: [planItem("ジャングルジム、トンネル遊具"), cityPage(1002830, "砂場、遊具で遊べる冒険広場が魅力です")],
    sandbox: [sandboxInPlan, cityPage(1002830, "砂場、遊具で遊べる冒険広場が魅力です")],
  },
  { id: "4180eeeb45", name: "竹園東公園", playground: [planItem("箱ブランコ"), cityPage(1002821, "池や遊具があり")], sandbox: [sandboxInPlan] },
  { id: "54792b2579", name: "二の宮公園", playground: [planItem("登り棒"), inclusivePage("すべり台とパネル遊具が一体となった複合遊具")], sandbox: [sandboxInPlan] },
  { id: "2f0d8429a1", name: "高野台公園", playground: [planItem("ブランコ、スプリング遊具")], sandbox: [sandboxInPlan] },
  { id: "8b62e6188f", name: "羽成公園", playground: [planItem("コンクリートすべり"), cityPage(1002831, "砂場や滑り台など、たくさんの遊具")] },
  { id: "7808fa8a4b", name: "川口公園", playground: [planItem("ローラー滑り台")] },
  { id: "556899825b", name: "松見公園", playground: [planItem("ブランコ")] },
  { id: "40e7cc8cdf", name: "大清水公園", playground: [planItem("複合遊具 すべり台")] },
  { id: "3311b674a6", name: "蓮沼公園", playground: [planItem("腰掛けブランコ"), list2018("スプリング ポニー、パンダ、ライオン")] },
  { id: "36592e1556", name: "八坂公園", playground: [planItem("ブランコ、ターザンロープ")] },
  { id: "0948e23a19", name: "ファミリースポーツ公園", playground: [planItem("すべり台、ブランコ"), cityPage(1002832, "遊具やテニスコート、ゲートボール場などが設置され")] },
  { id: "61c30139aa", name: "筑波北部公園", playground: [planType, inclusivePage("ハンモック型と幼児用バケット型のシートがあるブランコ")] },
  { id: "0c188faf45", name: "研究学園駅前公園", playground: [planType, list2018("すべり台")] },
  { id: "89c28dc01b", name: "天久保公園", playground: [planType, list2018("コンビネーション")] },
  { id: "d057690077", name: "さくら交通公園", playground: [planType, list2018("４連ブランコ、すべり台")] },
  { id: "e7d1a18e73", name: "並木公園", playground: [planType, list2018("すべり台、４連ブランコ")] },
  { id: "f0425cda15", name: "反町の森公園", playground: [planType, list2018("すべり台"), cityPage(1002819, "石の築山や遊具のある反町の森公園の写真")] },
  { id: "2782b4c9c3", name: "桜ニュータウン中央公園", playground: [planType, list2018("すべり台")] },
  { id: "6b77f1ae44", name: "小貝川スポーツ公園", playground: [planType, list2018("ブランコ、コンビネーション")] },
  { id: "fb97b203a1", name: "みどりの北近隣公園", playground: [cityPage(21303, "遊歩道、遊具、ユニバーサルトイレ及び駐車場などを備えています"), inclusivePage("幼児用バケット型と安全バー型のシートがあるブランコ")] },
  { id: "f2aca90a3b", name: "香取台吉祥公園", playground: [cityPage(1013179, "複合遊具"), list2018("複合遊具")] },
  {
    id: "e364831425",
    name: "洞峰公園",
    playground: [{ kind: "page", words: "コンビネーション遊具", url: "https://www.doho-park.com/facility/" }, cityPage(1002827, "フィールドアスレチック")],
  },
];

const byId = new Map(CHECKED_PLAY.map((checked) => [checked.id, checked]));

export const hasCheckedPlay = (parks: readonly Park[]): boolean => parks.some(({ id }) => byId.has(id));

export function withCheckedPlay(parks: readonly Park[]): Park[] {
  return parks.map((park) => {
    const checked = byId.get(park.id);
    if (!checked) return park;
    const known = new Set([...park.features, "playground", ...(checked.sandbox ? ["sandbox"] : [])]);
    return { ...park, features: PARK_FEATURES.filter((feature) => known.has(feature)) };
  });
}
