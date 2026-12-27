import Link from "next/link";

export function EndedNotice({ city }: { city: { slug: string; name: string } | null }) {
  return (
    <p className="app__notice">
      このイベントは終了しました。
      {city ? <Link href={`/areas/${city.slug}/events`}>{`${city.name}のこれからのイベント`}</Link> : <Link href="/events">これからのイベント</Link>}
      から探せます。
    </p>
  );
}
