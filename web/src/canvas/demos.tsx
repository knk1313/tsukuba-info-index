import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArticleActions,
  ArticleHeader,
  AuthorProfileCard,
  Breadcrumb,
  Button,
  CodeBlock,
  Dialog,
  EVENT_STATUS_BADGES,
  EntityHeader,
  EventCard,
  FilterPanel,
  Pagination,
  PlaceCard,
  SortSelect,
  SourceAttribution,
  getEventStatus,
  LinkCard,
  Prose,
  ShareIcon,
  TableOfContents,
  Tag,
  type DialogPlacement,
  type DialogSize,
  type TagSize,
  type TagVariant,
} from "../components";
import {
  LOCAL_NOW,
  PUBLISHED_AT,
  articleHeading,
  attribution,
  breadcrumbs,
  codeSample,
  entityHeaders,
  events,
  filterGroups,
  filterValues,
  linkSamples,
  places,
  profile,
  sortOptions,
  tocItems,
} from "./fixtures";

const LIKES = 128;

export function TagToggleDemo({
  label,
  initial,
  variant,
  size,
}: {
  label: string;
  initial: boolean;
  variant?: TagVariant;
  size?: TagSize;
}) {
  const [selected, setSelected] = useState(initial);
  return <Tag label={label} variant={variant} size={size} selected={selected} onClick={() => setSelected((s) => !s)} />;
}

export function DialogDemo({
  size,
  placement,
  title,
  description,
  children,
  withFooter = false,
}: {
  size?: DialogSize;
  placement?: DialogPlacement;
  title: string;
  description?: string;
  children?: ReactNode;
  withFooter?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="secondary" iconStart={<ShareIcon size={16} />} onClick={() => setOpen(true)}>
        シェアする
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size={size}
        placement={placement}
        title={title}
        description={description}
        footer={
          withFooter ? (
            <>
              <Button variant="ghost" onClick={close}>
                キャンセル
              </Button>
              <Button onClick={close}>シェアする</Button>
            </>
          ) : undefined
        }
      >
        {children}
      </Dialog>
    </>
  );
}

const copyWithoutClipboard = () => Promise.resolve();

export function ArticlePageDemo() {
  return (
    <div className="cv-article-page">
      <Breadcrumb items={breadcrumbs.deep} />
      <ArticleHeader
        title={articleHeading.title}
        lead={articleHeading.lead}
        cover={articleHeading.cover}
        author={profile.author}
        publishedAt={PUBLISHED_AT}
      />
      <ArticleActions likes={LIKES} />
      <TableOfContents items={tocItems} />
      <Prose>
        <h2 id="h-intro">はじめに</h2>
        <p>
          北向きのベランダは、冬になると<strong>直射日光がほとんど当たらない</strong>
          。それでも一年を通して収穫を続けるために、置き場所と土を見直した。
        </p>
        <h2 id="h-place">置き場所を決める</h2>
        <h3 id="h-light">日当たりを測る</h3>
        <p>
          スマートフォンの照度計アプリで、朝・昼・夕方の明るさを一週間記録した。値は<code>lux</code>
          で見る。
        </p>
        <ul>
          <li>朝：手すりの近くがいちばん明るい</li>
          <li>昼：室外機の上が意外と明るい</li>
        </ul>
        <blockquote>明るい場所は、季節によって動く。</blockquote>
      </Prose>
      <CodeBlock code={codeSample} language="ts" filename="water.ts" onCopy={copyWithoutClipboard} />
      <LinkCard {...linkSamples.base} thumbnail={linkSamples.thumbnail} />
      <div className="cv-article-page__tags">
        {["家庭菜園", "ハーブ", "ベランダ"].map((t) => (
          <Tag key={t} label={t} href="#group-tag" size="sm" />
        ))}
      </div>
      <ArticleActions likes={LIKES} />
      <AuthorProfileCard author={profile.author} bio={profile.bio} followers={profile.followers} />
    </div>
  );
}

const listEvents = [events.base, events.ongoing, events.cancelled, events.sparse, events.longTitle, events.ended];

export function LocalListPageDemo() {
  return (
    <div className="cv-local-list">
      <FilterPanel layout="inline" groups={filterGroups} values={filterValues} clearHref="/events" />
      <div className="cv-local-list__main">
        <div className="cv-local-list__bar">
          <span>42件</span>
          <SortSelect options={sortOptions} value="date" hiddenFields={[{ name: "date", value: "weekend" }]} />
        </div>
        <div className="cv-local-list__grid">
          {listEvents.map((event, i) => (
            <EventCard
              key={i}
              event={event}
              now={LOCAL_NOW}
              footer={
                <SourceAttribution
                  variant="inline"
                  sources={attribution.sources.slice(0, 1)}
                  checkedAt={attribution.checkedAt.fresh}
                  now={LOCAL_NOW}
                />
              }
            />
          ))}
        </div>
        <Pagination page={2} totalPages={5} hrefFor={(page) => (page === 1 ? "/events" : `/events?page=${page}`)} />
      </div>
    </div>
  );
}

export function LocalDetailPageDemo() {
  return (
    <div className="cv-local-detail">
      <EntityHeader {...entityHeaders.event} status={EVENT_STATUS_BADGES[getEventStatus(events.base, LOCAL_NOW)]} />
      <PlaceCard place={places.facility} />
      <SourceAttribution sources={attribution.sources} checkedAt={attribution.checkedAt.fresh} now={LOCAL_NOW} />
    </div>
  );
}

export function OpenedDisclosure({ height, children }: { height: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const details = ref.current?.querySelector("details");
    if (details) details.open = true;
  }, []);
  return (
    <div ref={ref} className="cv-header-bar" style={{ minHeight: height, alignItems: "flex-start" }}>
      {children}
    </div>
  );
}
