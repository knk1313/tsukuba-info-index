"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon } from "../components";
import { Link } from "../platform/link";
import type { ParkFeature } from "./park";
import { FeatureName, ParkFeatures } from "./ParkFeatures";
import "./ParkFinder.css";

const STEP = 20;

export interface ParkEntry {
  id: string;
  name: string;
  href: string;
  features: readonly ParkFeature[];
}

export type NearParkEntry = ParkEntry & { distance: string };

export function ParkSelect({ label, value, onChange, children }: { label: string; value: string | null; onChange: (value: string | null) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="app__park-select">
      <label className="bu-entity__sr" htmlFor={id}>
        {label}
      </label>
      <select id={id} value={value ?? ""} onChange={(event) => onChange(event.target.value || null)}>
        {children}
      </select>
      <ChevronDownIcon size={16} />
    </div>
  );
}

interface ParkFiltersProps {
  features: readonly ParkFeature[];
  pressed: readonly ParkFeature[];
  onChange: (pressed: ParkFeature[]) => void;
  selects?: ReactNode;
}

export function ParkFilters({ features, pressed, onChange, selects }: ParkFiltersProps) {
  const toggles = features.map((feature) => {
    const on = pressed.includes(feature);
    return (
      <button key={feature} type="button" aria-pressed={on} onClick={() => onChange(on ? pressed.filter((f) => f !== feature) : [...pressed, feature])}>
        <FeatureName feature={feature} size={16} />
      </button>
    );
  });
  if (selects === undefined) {
    return (
      <div className="app__park-filters" role="group" aria-label="設備と料金">
        {toggles}
      </div>
    );
  }
  return (
    <div className="app__park-filters">
      <div className="app__park-toggles" role="group" aria-label="設備と料金">
        {toggles}
      </div>
      <div className="app__park-selects">{selects}</div>
    </div>
  );
}

export function ParkCount({ total, unplaced }: { total: number; unplaced: number }) {
  return (
    <p className="app__park-count" role="status">
      {total}件{unplaced > 0 && <span>（{unplaced}件は地図に印なし）</span>}
    </p>
  );
}

function ParkLink({ park }: { park: ParkEntry }) {
  return (
    <Link href={park.href} prefetch={false}>
      {park.name}
    </Link>
  );
}

export function ParkItems({ parks }: { parks: readonly ParkEntry[] }) {
  return (
    <ul className="app__park-list">
      {parks.map((park) => (
        <li key={park.id}>
          <ParkLink park={park} />
          <ParkFeatures features={park.features} />
        </li>
      ))}
    </ul>
  );
}

export function ParkSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="app__section">
      <div className="app__section-head">
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function NearestList({ from, parks }: { from: string; parks: readonly NearParkEntry[] }) {
  const list = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState(STEP);
  const left = parks.length - shown;
  const more = () => {
    flushSync(() => setShown(shown + STEP));
    list.current?.children[shown]?.querySelector("a")?.focus();
  };
  return (
    <ParkSection title={`${from}から近い順（${parks.length}件）`}>
      <ol ref={list} className="app__park-list">
        {parks.slice(0, shown).map((park) => (
          <li key={park.id}>
            <ParkLink park={park} />
            <div className="app__park-facts">
              <span>直線で{park.distance}</span>
              <ParkFeatures features={park.features} />
            </div>
          </li>
        ))}
      </ol>
      {left > 0 && (
        <button type="button" className="app__park-more" onClick={more}>
          もっと見る（残り{left}件）
        </button>
      )}
    </ParkSection>
  );
}

export function PositionNote({ placed, approximate, station = false }: { placed: boolean; approximate: boolean; station?: boolean }) {
  if (!placed) return null;
  return (
    <p className="app__guide-note">
      印はおおよその位置。
      {approximate && "一部は国土交通省「街区レベル位置参照情報」（2025年）を加工して作成。"}
      {station && "駅の位置は国土交通省「国土数値情報（鉄道データ）」（2023年）を加工して作成。"}
    </p>
  );
}

export function UnknownNote({ note }: { note: string | null }) {
  return note && <p className="app__guide-note">{note}</p>;
}

export function NoMatchingParks({ onClear }: { onClear: () => void }) {
  return (
    <p className="app__empty">
      条件に合う公園はありません。
      <button type="button" className="app__park-clear" onClick={onClear}>
        条件をクリア
      </button>
    </p>
  );
}
