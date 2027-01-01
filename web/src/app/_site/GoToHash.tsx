"use client";

import { useEffect } from "react";

type Find = (id: string) => Pick<Element, "scrollIntoView"> | null;

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function goToHash({ hash, scrollY }: { hash: string; scrollY: number }, find: Find) {
  if (hash.length < 2 || scrollY > 0) return;
  find(decoded(hash.slice(1)))?.scrollIntoView();
}

export function placeLeft({ type, documentPath, path }: { type: string; documentPath: string; path: string }, kept: string | null): number | null {
  if ((type !== "back_forward" && type !== "reload") || documentPath !== path || !kept) return null;
  const place = Number(kept);
  return Number.isFinite(place) ? place : null;
}

export function startPlace({ left, hash, scrollY }: { left: number | null; hash: string; scrollY: number }, find: Find, scrollTo: (x: number, y: number) => void) {
  if (left === null) goToHash({ hash, scrollY }, find);
  else scrollTo(0, left);
}

function read(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function keep(key: string, place: number) {
  try {
    window.sessionStorage.setItem(key, String(place));
  } catch {
    return;
  }
}

function openedAs(): { type: string; documentPath: string } {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (!entry) return { type: "", documentPath: "" };
  const { pathname, search } = new URL(entry.name);
  return { type: entry.type, documentPath: pathname + search };
}

export function GoToHash() {
  useEffect(() => {
    const { hash, pathname, search } = window.location;
    const path = pathname + search;
    const key = `place:${path}`;
    startPlace(
      { left: placeLeft({ ...openedAs(), path }, read(key)), hash, scrollY: window.scrollY },
      (id) => document.getElementById(id),
      (x, y) => window.scrollTo(x, y),
    );
    const leave = () => keep(key, window.scrollY);
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, []);
  return null;
}
