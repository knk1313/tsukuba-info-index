"use client";

import { useEffect } from "react";

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function goToHash({ hash, scrollY }: { hash: string; scrollY: number }, find: (id: string) => Pick<Element, "scrollIntoView"> | null) {
  if (hash.length < 2 || scrollY > 0) return;
  find(decoded(hash.slice(1)))?.scrollIntoView();
}

export function GoToHash() {
  useEffect(() => goToHash({ hash: window.location.hash, scrollY: window.scrollY }, (id) => document.getElementById(id)), []);
  return null;
}
