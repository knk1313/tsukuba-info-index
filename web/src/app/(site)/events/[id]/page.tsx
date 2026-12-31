import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cacheLife, cacheTag } from "next/cache";
import { Suspense } from "react";
import { EntityHeader, EventCard, SourceAttribution, eventBadge, formatEventFee, getEventStatus } from "@/components";
import { formatEventSchedule } from "@/components/format";
import { eventFee, eventPath, eventSchedule, eventStatus, headingDate, isOver, placePath, runUntilOver, shownOccurrences, toEventSummary, toSources, wholeRun, type OccurrenceTimes } from "@/lib/search/mappers";
import { parseEventQuery } from "@/lib/search/params";
import { breadcrumbJsonLd, eventJsonLd, serializeJsonLd, webPageJsonLd } from "@/lib/seo/jsonld";
import { detailMetadata, eventDescription, eventHeading, title } from "@/lib/seo/metadata";
import { eventFacts, heldDaysNote } from "@/lib/facts";
import { formerName, nameForSearch } from "@/lib/former-name";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG, staticIds } from "@/lib/search/cache";
import { getEntity, listIndexableEntities, nearbyPlaces, searchEvents } from "@/lib/search/repository";
import { EndedNotice } from "@/area/EndedNotice";
import { MapLink } from "@/app/_site/MapLink";
import { NearbyParks } from "@/app/_site/NearbyParks";
import { NextStep, eventNextStep, openApplicationUrl } from "@/app/_site/NextStep";
import { sourcesFirst } from "@/app/_site/detail-order";
import { RELATED_CANDIDATES, notYetOver, relatedRows } from "@/app/_site/related";
import { SITE } from "@/site";
import { CardGrid } from "@/area/CardGrid";
import { EmptyState } from "@/area/EmptyState";
import { FactDetail, FactTable } from "@/area/FactTable";
import { Notice } from "@/area/Notice";
import { DetailSection } from "@/area/Sections";

export async function generateStaticParams() {
  return staticIds(await listIndexableEntities(), "event");
}

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  return cachedEventMetadata(id);
}

function occurrenceText(o: OccurrenceTimes): string | null {
  return formatEventSchedule(eventSchedule(o.starts_on, o.ends_on, o.start_time, o.end_time));
}

async function cachedEventMetadata(id: string): Promise<Metadata> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "event" || !entity.event) {
    return { title: title("イベントが見つかりません"), robots: { index: false } };
  }
  const run = wholeRun(entity.event.occurrences, new Date());
  const dateText = run ? occurrenceText(run) : null;
  const dated = headingDate(entity.event.occurrences, entity.event.event_status, new Date());
  return detailMetadata(
    eventPath(entity.public_id),
    eventHeading({ name: nameForSearch(entity.name), city: entity.city?.name ?? null, startsOn: dated?.startsOn ?? null, endsOn: dated?.endsOn ?? null, ended: dated?.ended }),
    eventDescription({
      name: nameForSearch(entity.name),
      city: entity.city?.name ?? null,
      dateText,
      venue: entity.event.venue_name,
      feeText: entity.event.fee_text ?? (entity.event.is_free ? "無料" : null),
    }),
    false,
  );
}

export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <main className="app__main app__article">
      <Suspense fallback={<EmptyState>イベントを読み込んでいます</EmptyState>}>
        <EventDetail params={params} />
      </Suspense>
    </main>
  );
}

async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CachedEventDetail id={id} />;
}

async function CachedEventDetail({ id }: { id: string }) {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const entity = await getEntity(id);
  if (!entity || entity.kind !== "event" || !entity.event) notFound();
  const now = new Date().toISOString();
  const others = entity.city
    ? relatedRows(notYetOver((await searchEvents({ ...parseEventQuery({}), cities: [entity.city.slug] }, new Date(now), RELATED_CANDIDATES)).items, now), entity.public_id)
    : [];
  const parks = await nearbyPlaces(entity.public_id, "park");
  const event = entity.event;
  const { shown, extra, main } = shownOccurrences(event.occurrences, new Date(now));
  const run = wholeRun(event.occurrences, new Date(now));
  const ended = isOver(event.occurrences, new Date(now));
  const schedules = shown.map(occurrenceText).filter((text): text is string => Boolean(text));
  const current = main && runUntilOver(main, event.occurrences, new Date(now));
  const summary = {
    schedule: current ? eventSchedule(current.starts_on, current.ends_on, current.start_time, current.end_time, current.days_known) : null,
    status: eventStatus(event.event_status),
  };
  const place = [event.venue_name, event.address].filter(Boolean).join("　");
  const fee = eventFee(event.is_free, event.fee_text);
  const rows = eventFacts({
    schedules,
    scheduleNote: heldDaysNote({ schedule: summary.schedule, officialUrl: event.official_url, open: !ended && summary.status === "scheduled" }),
    extraCount: extra,
    place,
    fee: fee ? formatEventFee(fee.kind === "paid" ? { ...fee, note: null } : fee) : null,
    feeText: event.fee_text,
    audiences: event.audiences,
    formerName: formerName(entity.name),
  });

  const breadcrumbs = [
    { label: "ホーム", href: "/" },
    { label: "イベント", href: "/events" },
    ...(entity.city ? [{ label: entity.city.name, href: `/areas/${entity.city.slug}/events` }] : []),
    { label: entity.name },
  ];
  const path = eventPath(entity.public_id);
  const description = eventDescription({
    name: nameForSearch(entity.name),
    city: entity.city?.name ?? null,
    venue: event.venue_name,
    dateText: run ? occurrenceText(run) : null,
    feeText: event.fee_text ?? (event.is_free ? "無料" : null),
  });
  const structured = [
    breadcrumbJsonLd(breadcrumbs, path),
    webPageJsonLd({
      path,
      name: `${entity.name}（${entity.city?.name ?? SITE.around}）`,
      description,
      lastVerifiedAt: entity.last_verified_at,
      sources: toSources(entity.sources),
    }),
    ...eventJsonLd({
      name: entity.name,
      path,
      description,
      occurrences: shown,
      eventStatus: event.event_status,
      venueName: event.venue_name,
      address: event.address,
      city: entity.city?.name ?? null,
      isFree: event.is_free,
      over: ended,
      officialUrl: event.official_url,
    }),
  ];

  const status = getEventStatus(summary, now);
  const applicationUrl = openApplicationUrl({ url: event.application_url, ended, status: summary.status });
  const leadWithSources = sourcesFirst(event.official_url, applicationUrl);
  const sources = <SourceAttribution sources={toSources(entity.sources)} checkedAt={entity.last_verified_at} now={now} />;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structured) }} />
      <EntityHeader
        breadcrumbs={breadcrumbs}
        category={entity.category?.name}
        title={entity.name}
        municipality={entity.city?.name}
        status={status === "unknown" ? null : eventBadge(summary, now)}
        summary={entity.summary}
        officialUrl={event.official_url}
        reservationUrl={applicationUrl}
      />
      {ended && <EndedNotice held={status === "ended"} city={others.length > 0 ? entity.city : null} />}
      {!ended && entity.status === "stale" && (
        <Notice>情報が古い可能性があります。公式サイトで確かめてください。</Notice>
      )}
      <DetailSection heading="開催情報">
        <FactTable
          facts={rows.map((row) => ({
            term: row.term,
            value: (
              <>
                {row.value}
                {row.note ? `（${row.note}）` : ""}
                {row.term === "場所" && <MapLink name={event.venue_name} address={event.address} city={entity.city?.name ?? null} />}
                {row.detail && <FactDetail>{row.detail}</FactDetail>}
              </>
            ),
          }))}
        />
        <NextStep step={eventNextStep({ officialUrl: event.official_url, applicationUrl, ended })} />
        {event.place_public_id && event.place_kind && (
          <p>
            <Link href={placePath(event.place_kind, event.place_public_id)}>会場の情報を見る</Link>
          </p>
        )}
      </DetailSection>
      {leadWithSources && sources}
      <NearbyParks parks={parks} heading="会場の近くの公園" />
      {others.length > 0 && entity.city && (
        <DetailSection heading={<>{entity.city.name}のほかのイベント</>} links={[{ label: "すべて見る", href: `/areas/${entity.city.slug}/events` }]}>
          <CardGrid>
            {others.map((row) => (
              <EventCard key={row.public_id} event={toEventSummary(row)} now={now} layout="compact" headingLevel={3} />
            ))}
          </CardGrid>
        </DetailSection>
      )}
      {!leadWithSources && sources}
    </>
  );
}
