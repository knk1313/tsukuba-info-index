import { createHash } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { PLACE_KINDS, type PlaceKind } from "@/lib/places";
import { PUBLIC_CACHE_LIFE, PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { getEntity } from "@/lib/search/repository";
import { SITE_NAME } from "@/lib/seo/config";
import { OG_CONTENT_TYPE, OG_SIZE, renderDetailOg } from "@/lib/seo/og";
import { eventShareCard, placeShareCard, type ShareCard } from "@/lib/seo/og-cards";
import { ANY_VERSION, SHARE_IMAGE_ID } from "@/lib/seo/paths";

export interface ShareImageProps {
  params: Promise<{ id: string }>;
}

type ShareKind = "event" | PlaceKind;

const IMAGE_CACHE_LIFE = { stale: 300, revalidate: 3600, expire: 86400 };
const FALLBACK_CACHE_LIFE = { stale: 60, revalidate: 60, expire: 3600 };

async function shareCard(kind: ShareKind, id: string | undefined): Promise<ShareCard | null> {
  "use cache";
  cacheLife(PUBLIC_CACHE_LIFE);
  cacheTag(PUBLIC_DATA_TAG);
  const entity = id ? await getEntity(id) : null;
  if (entity?.kind !== kind) return null;
  if (kind === "event") return entity.event ? eventShareCard(entity, new Date()) : null;
  return entity.place ? placeShareCard(entity, PLACE_KINDS[kind].label) : null;
}

function shareImageId(card: ShareCard | null): string {
  return card ? createHash("sha256").update(JSON.stringify(card)).digest("hex").slice(0, 8) : SHARE_IMAGE_ID;
}

export async function shareImages(kind: ShareKind, id: string | undefined) {
  const card = id?.endsWith(ANY_VERSION) ? null : await shareCard(kind, id);
  return [{ id: shareImageId(card), alt: card?.alt ?? SITE_NAME, size: OG_SIZE, contentType: OG_CONTENT_TYPE }];
}

async function shareImageBytes(card: ShareCard | null): Promise<ArrayBuffer> {
  "use cache";
  cacheTag(PUBLIC_DATA_TAG);
  const { png, drawn } = await renderDetailOg(card);
  cacheLife(drawn ? IMAGE_CACHE_LIFE : FALLBACK_CACHE_LIFE);
  return png;
}

export async function shareImageResponse(kind: ShareKind, { params }: ShareImageProps): Promise<Response> {
  const { id } = await params;
  const card = await shareCard(kind, id.replace(ANY_VERSION, ""));
  return new Response(await shareImageBytes(card), { headers: { "content-type": OG_CONTENT_TYPE } });
}
