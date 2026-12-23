import { connection } from "next/server";
import { PLACE_KINDS } from "@/lib/places";
import { getEntity } from "@/lib/search/repository";
import { OG_CONTENT_TYPE, OG_SIZE, renderDetailOg } from "@/lib/seo/og";

const CONFIG = PLACE_KINDS.workspace;

export const alt = "つくばについて";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const entity = await getEntity(id);
  const found = entity && entity.kind === CONFIG.kind && entity.place ? entity : null;
  return renderDetailOg(found && { name: found.name, city: found.city?.name ?? null, label: CONFIG.label });
}
