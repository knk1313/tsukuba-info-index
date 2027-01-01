"use client";

import Link from "next/link";
import { EmptyState } from "@/area/EmptyState";
import { PageTitle } from "@/area/PageText";
import { Button } from "@/components";

export default function SiteError({ retry }: { retry: () => void }) {
  return (
    <main className="app__main">
      <PageTitle>ページを読み込めませんでした</PageTitle>
      <EmptyState>
        <Button variant="secondary" onClick={() => retry()}>
          もう一度読み込む
        </Button>{" "}
        <Link href="/">トップへ</Link>
      </EmptyState>
    </main>
  );
}
