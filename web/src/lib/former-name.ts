const CEREMONY = /(?<![百\d])(?:二十歳(?:\(はたち\))?|はたち|ハタチ|20[歳才])(?:(?:の|を)?(?:つどい|集い|(?:記念)?式典)|(?:の門出)?を?祝う(?:会|式|つどい|集い))(?:式典)?(?:[\s\d]*年?度?)?(?:\([^)]*\))?$/;
const AROUND_THE_CEREMONY = /募集|前撮り|後撮り|説明会|実行委員|リハーサル|会議/;
const FORMER_NAME = "成人式";

export function formerName(name: string): string | null {
  const plain = name.normalize("NFKC");
  return CEREMONY.test(plain) && !AROUND_THE_CEREMONY.test(plain) && !plain.includes(FORMER_NAME) ? FORMER_NAME : null;
}

export function nameForSearch(name: string): string {
  const former = formerName(name);
  return former ? `${name}（${former}）` : name;
}
