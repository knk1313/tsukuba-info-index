const CEREMONY = /(?:二十歳|はたち|ハタチ|(?<!\d)20[歳才])(?:(?:の|を)?(?:つどい|集い|(?:記念)?式典)|を?祝う(?:会|式|つどい|集い))/;
const AROUND_THE_CEREMONY = /募集|前撮り|説明会|打合せ|打ち合わせ|会議|後撮り|体験/;
const FORMER_NAME = "成人式";

export function formerName(name: string): string | null {
  const plain = name.normalize("NFKC");
  return CEREMONY.test(plain) && !AROUND_THE_CEREMONY.test(plain) && !plain.includes(FORMER_NAME) ? FORMER_NAME : null;
}

export function nameForSearch(name: string): string {
  const former = formerName(name);
  return former ? `${name}（${former}）` : name;
}
