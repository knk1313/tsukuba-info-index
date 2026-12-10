import { cx } from "./cx";
import { formatDateTime, parseInstant } from "./format";
import { ChevronDownIcon } from "./icons";
import { ProvenanceBadge, type Provenance } from "./ProvenanceBadge";
import "./RevisionTimeline.css";

export interface RevisionChange {
  field: string;
  before: string | null;
  after: string | null;
}

export interface Revision {
  id: string;
  at: string;
  actor: Provenance;
  actorName?: string | null;
  reason?: string | null;
  changes: readonly RevisionChange[];
}

export interface RevisionTimelineProps {
  revisions: readonly Revision[];
  title?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

export function sortRevisions(revisions: readonly Revision[]): Revision[] {
  const time = (r: Revision) => parseInstant(r.at)?.getTime() ?? Number.NEGATIVE_INFINITY;
  return [...revisions].sort((a, b) => time(b) - time(a));
}

function Before({ value }: { value: string | null }) {
  const empty = !value;
  return (
    <del className={empty ? "is-empty" : undefined}>
      <span className="bu-timeline__sr">変更前：</span>
      {empty ? "（空）" : value}
    </del>
  );
}

function After({ value }: { value: string | null }) {
  const empty = !value;
  return (
    <ins className={empty ? "is-empty" : undefined}>
      <span className="bu-timeline__sr">変更後：</span>
      {empty ? "（空）" : value}
    </ins>
  );
}

export function RevisionTimeline({ revisions, title = "変更の履歴", headingLevel = 2, className }: RevisionTimelineProps) {
  const Title = `h${headingLevel}` as const;
  return (
    <section className={cx("bu-timeline", className)}>
      <Title className="bu-timeline__title">{title}</Title>
      {revisions.length === 0 ? (
        <p className="bu-timeline__empty">変更の履歴はありません。</p>
      ) : (
        <ol className="bu-timeline__list">
          {sortRevisions(revisions).map((revision) => (
            <li key={revision.id} className={cx("bu-timeline__item", `is-${revision.actor}`)}>
              <span className="bu-timeline__marker" aria-hidden="true"></span>
              <details className="bu-timeline__details">
                <summary className="bu-timeline__summary">
                  <span className="bu-timeline__head">
                    <ProvenanceBadge source={revision.actor} describe />
                    {parseInstant(revision.at) ? (
                      <time dateTime={revision.at}>{formatDateTime(revision.at)}</time>
                    ) : (
                      <span className="bu-timeline__time">日時不明</span>
                    )}
                    {revision.actorName && <span className="bu-timeline__actor">{revision.actorName}</span>}
                    <ChevronDownIcon size={16} className="bu-timeline__chevron" />
                  </span>
                  {revision.reason && <span className="bu-timeline__reason">{revision.reason}</span>}
                </summary>
                {revision.changes.length === 0 ? (
                  <p className="bu-timeline__nochange">項目の変更はありません</p>
                ) : (
                  <ul className="bu-timeline__changes">
                    {revision.changes.map((change, i) => (
                      <li key={`${i}-${change.field}`}>
                        <span className="bu-timeline__field">{change.field}</span>
                        <Before value={change.before} />
                        <span aria-hidden="true">→</span>
                        <After value={change.after} />
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
