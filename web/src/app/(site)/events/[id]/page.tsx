import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { EVENT_STATUS_BADGES, EntityHeader, EventCard, SourceAttribution, formatEventFee, getEventStatus } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { eventFee, eventPath, eventSchedule, eventStatus, placePath, toEventSummary, toSources } from "@/lib/search/mappers";
import { parseEventQuery } from "@/lib/search/params";
import { breadcrumbJsonLd, eventJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { detailMetadata, eventDescription, title } from "@/lib/seo/metadata";
import { tokyoToday } from "@/lib/search/dates";
import { getEntity, searchEvents } from "@/lib/search/repository";

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "event" || !entity.event) {
    return { title: title("イベントが見つかりません"), robots: { index: false } };
  }
  await connection();
  const today = tokyoToday(new Date());
  const next = entity.event.occurrences.find((o) => o.ends_on >= today) ?? entity.event.occurrences[0];
  const dateText = next
    ? formatEventSchedule(eventSchedule(next.starts_on, next.ends_on, next.start_time, next.end_time))
    : null;
  return detailMetadata(
    eventPath(entity.public_id),
    `${entity.name}（${entity.city?.name ?? "つくば周辺"}）`,
    eventDescription({
      name: entity.name,
      city: entity.city?.name ?? null,
      dateText,
      venue: entity.event.venue_name,
      feeText: entity.event.fee_text ?? (entity.event.is_free ? "無料" : null),
    }),
    false,
  );
}

function isoStart(o: { starts_on: string; start_time: string | null }): string {
  return o.start_time ? `${o.starts_on}T${o.start_time.slice(0, 5)}:00+09:00` : o.starts_on;
}

function isoEnd(o: { ends_on: string; end_time: string | null }): string {
  return o.end_time ? `${o.ends_on}T${o.end_time.slice(0, 5)}:00+09:00` : o.ends_on;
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
  const others = entity.city
    ? (await searchEvents({ ...parseEventQuery({}), cities: [entity.city.slug] }, new Date(now), 7)).items
        .filter((row) => row.public_id !== entity.public_id)
        .slice(0, 6)
    : [];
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

  const breadcrumbs = [
    { label: "ホーム", href: "/" },
    { label: "イベント", href: "/events" },
    ...(entity.city ? [{ label: entity.city.name, href: `/areas/${entity.city.slug}/events` }] : []),
    { label: entity.name },
  ];
  const path = eventPath(entity.public_id);
  const structured = [
    breadcrumbJsonLd(breadcrumbs, path),
    eventJsonLd({
      name: entity.name,
      path,
      startDate: next ? isoStart(next) : null,
      endDate: next ? isoEnd(next) : null,
      eventStatus: event.event_status,
      venueName: event.venue_name,
      address: event.address,
      city: entity.city?.name ?? null,
      isFree: event.is_free,
      officialUrl: event.official_url,
    }),
  ].filter((item) => item !== null);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structured) }} />
      <EntityHeader
        breadcrumbs={breadcrumbs}
        category={entity.category?.name}
        title={entity.name}
        municipality={entity.city?.name}
        status={EVENT_STATUS_BADGES[getEventStatus(summary, now)]}
        summary={entity.summary}
        officialUrl={event.official_url}
        reservationUrl={event.application_url}
      />
      {entity.status === "stale" && (
        <p className="app__notice">情報が古い可能性があります。公式サイトで確かめてください。</p>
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
        {event.place_public_id && event.place_kind && (
          <p>
            <Link href={placePath(event.place_kind, event.place_public_id)}>会場の情報を見る</Link>
          </p>
        )}
      </section>
      {others.length > 0 && entity.city && (
        <section className="app__detail">
          <div className="app__section-head">
            <h2>{entity.city.name}のほかのイベント</h2>
            <Link href={`/areas/${entity.city.slug}/events`}>すべて見る</Link>
          </div>
          <div className="app__event-grid">
            {others.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now} layout="compact" headingLevel={3} />
            ))}
          </div>
        </section>
      )}
      <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />
    </>
  );
}
