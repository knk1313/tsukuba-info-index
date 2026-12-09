import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EVENT_STATUS_BADGES, EntityHeader, SourceAttribution, formatEventFee, getEventStatus } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { eventFee, eventSchedule, eventStatus, placePath, toSources } from "@/lib/search/mappers";
import { tokyoToday } from "@/lib/search/dates";
import { getEntity } from "@/lib/search/repository";

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "event") return { title: "イベントが見つかりません | つくばについて" };
  return { title: `${entity.name} - ${entity.city?.name ?? "つくば周辺"} | つくばについて` };
}

export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<p className="app__empty">イベントを読み込んでいます</p>}>
        <EventDetail params={params} />
      </Suspense>
    </main>
  );
}

const UPCOMING_LIMIT = 10;

async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "event" || !entity.event) notFound();
  const now = new Date().toISOString();
  const event = entity.event;
  const today = tokyoToday(new Date(now));
  const occurrences = event.occurrences.filter((o) => o.ends_on >= today);
  const shown = (occurrences.length ? occurrences : event.occurrences).slice(0, UPCOMING_LIMIT);
  const schedules = shown
    .map((o) => formatEventSchedule(eventSchedule(o.starts_on, o.ends_on, o.start_time, o.end_time)))
    .filter((text): text is string => Boolean(text));
  const next = shown[0];
  const summary = {
    schedule: next ? eventSchedule(next.starts_on, next.ends_on, next.start_time, next.end_time) : null,
    status: eventStatus(event.event_status),
  };
  const place = [event.venue_name, event.address].filter(Boolean).join("　");
  const rows = [
    {
      term: "日時",
      value: schedules.length ? schedules.join("\n") : "日時不明",
      note: occurrences.length > UPCOMING_LIMIT ? `ほか${occurrences.length - UPCOMING_LIMIT}回` : null,
    },
    { term: "場所", value: place || "場所不明", note: null },
    { term: "料金", value: formatEventFee(eventFee(event.is_free, event.fee_text)), note: event.fee_text },
    { term: "対象", value: event.audiences.length ? event.audiences.join("、") : "記載なし", note: null },
  ];

  return (
    <>
      <EntityHeader
        breadcrumbs={[
          { label: "ホーム", href: "/" },
          { label: "イベント", href: "/events" },
          ...(entity.city ? [{ label: entity.city.name, href: `/events?city=${entity.city.slug}` }] : []),
          { label: entity.name },
        ]}
        category={entity.category?.name}
        title={entity.name}
        municipality={entity.city?.name}
        status={EVENT_STATUS_BADGES[getEventStatus(summary, now)]}
        summary={entity.summary}
        officialUrl={event.official_url}
        reservationUrl={event.application_url}
      />
      {entity.status === "stale" && (
        <p className="app__notice">この情報は古くなっている可能性があります。公式サイトで最新の情報を確かめてください。</p>
      )}
      <section className="app__detail">
        <h2>開催情報</h2>
        <dl className="app__facts">
          {rows.map((row) => (
            <div key={row.term}>
              <dt>{row.term}</dt>
              <dd>
                {row.value}
                {row.note && row.note !== row.value ? `（${row.note}）` : ""}
              </dd>
            </div>
          ))}
        </dl>
        {event.place_public_id && (
          <p>
            <Link href={placePath("facility", event.place_public_id)}>会場の施設の情報を見る</Link>
          </p>
        )}
      </section>
      <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />
    </>
  );
}
