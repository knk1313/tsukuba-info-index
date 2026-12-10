import "server-only";
import { adminClient } from "./server-client";

function fail(what: string, error: { message: string }): never {
  throw new Error(`${what}: ${error.message}`);
}

export interface Counts {
  openReviews: number;
  pendingDuplicates: number;
  recentErrors: number;
}

export async function dashboardCounts(): Promise<Counts> {
  const supabase = await adminClient();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [reviews, duplicates, errors] = await Promise.all([
    supabase.from("review_queue").select("id", { count: "exact", head: true }).eq("state", "open"),
    supabase.from("duplicate_candidates").select("id", { count: "exact", head: true }).eq("decision", "pending"),
    supabase.from("job_errors").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  return {
    openReviews: reviews.count ?? 0,
    pendingDuplicates: duplicates.count ?? 0,
    recentErrors: errors.count ?? 0,
  };
}

export async function listOpenReviews(limit = 50, offset = 0) {
  const supabase = await adminClient();
  const { data, error, count } = await supabase
    .from("review_queue")
    .select("id, reason, detail, created_at, entity:entities!inner(id, public_id, kind, name, status)", { count: "exact" })
    .eq("state", "open")
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) fail("review_queue", error);
  return { items: data ?? [], total: count ?? 0 };
}

export async function getReview(reviewId: string) {
  const supabase = await adminClient();
  const { data: review, error } = await supabase
    .from("review_queue")
    .select(
      "id, reason, state, detail, created_at, entity_id, extraction:extractions(id, method, model, prompt_version, output, evidence, document:source_documents(url, fetched_at))",
    )
    .eq("id", reviewId)
    .maybeSingle();
  if (error) fail("review_queue", error);
  if (!review) return null;
  const [entity, snapshot] = await Promise.all([
    supabase.from("entities").select("id, public_id, kind, name, status, verification, field_origins").eq("id", review.entity_id).single(),
    supabase.rpc("admin_snapshot", { p_entity_id: review.entity_id }),
  ]);
  if (entity.error) fail("entities", entity.error);
  if (snapshot.error) fail("admin_snapshot", snapshot.error);
  return { review, entity: entity.data, snapshot: (snapshot.data ?? {}) as Record<string, unknown> };
}

export async function getAdminEntity(publicId: string) {
  const supabase = await adminClient();
  const { data: entity, error } = await supabase
    .from("entities")
    .select(
      "id, public_id, kind, name, status, verification, field_origins, first_seen_at, last_fetched_at, last_verified_at, published_at",
    )
    .eq("public_id", publicId)
    .maybeSingle();
  if (error) fail("entities", error);
  if (!entity) return null;
  const [snapshot, revisions, sources] = await Promise.all([
    supabase.rpc("admin_snapshot", { p_entity_id: entity.id }),
    supabase
      .from("entity_revisions")
      .select("id, actor, reason, changes, created_at")
      .eq("entity_id", entity.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("entity_sources")
      .select("source_url, first_seen_at, last_seen_at, missing_since, missed_count, source:sources(slug, name, attribution)")
      .eq("entity_id", entity.id),
  ]);
  if (snapshot.error) fail("admin_snapshot", snapshot.error);
  if (revisions.error) fail("entity_revisions", revisions.error);
  if (sources.error) fail("entity_sources", sources.error);
  return {
    entity,
    snapshot: (snapshot.data ?? {}) as Record<string, unknown>,
    revisions: revisions.data ?? [],
    sources: sources.data ?? [],
  };
}

export interface EntityFilter {
  kind?: string;
  status?: string;
  q?: string;
}

export async function listEntities(filter: EntityFilter, limit = 50, offset = 0) {
  const supabase = await adminClient();
  let query = supabase
    .from("entities")
    .select("id, public_id, kind, name, status, verification, last_verified_at, updated_at, city:cities(name)", {
      count: "exact",
    })
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (filter.kind) query = query.eq("kind", filter.kind);
  if (filter.status) query = query.eq("status", filter.status);
  if (filter.q) query = query.ilike("name", `%${filter.q.replace(/[%_]/g, "")}%`);
  const { data, error, count } = await query;
  if (error) fail("entities", error);
  return { items: data ?? [], total: count ?? 0 };
}

export async function listDuplicates() {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("duplicate_candidates")
    .select(
      "id, score, evidence, created_at, a:entities!duplicate_candidates_entity_a_fkey(id, public_id, name, kind), b:entities!duplicate_candidates_entity_b_fkey(id, public_id, name, kind)",
    )
    .eq("decision", "pending")
    .order("score", { ascending: false });
  if (error) fail("duplicate_candidates", error);
  return data ?? [];
}

export async function listSources() {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("sources")
    .select("id, slug, name, url, fetch_method, license, commercial_use, permission_required, enabled, fetch_interval, notes")
    .order("slug");
  if (error) fail("sources", error);
  return data ?? [];
}

export async function listJobs(limit = 50) {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("ingestion_jobs")
    .select(
      "id, status, started_at, finished_at, documents_fetched, documents_changed, records_extracted, error_count, message, source:sources(slug, name)",
    )
    .order("started_at", { ascending: false })
    .limit(limit);
  if (error) fail("ingestion_jobs", error);
  return data ?? [];
}

export async function listErrors(limit = 100) {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("job_errors")
    .select("id, stage, message, detail, created_at, job_id, source:sources(slug, name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("job_errors", error);
  return data ?? [];
}

export async function getJob(jobId: string) {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("ingestion_jobs")
    .select(
      "id, status, started_at, finished_at, documents_fetched, documents_changed, records_extracted, error_count, message, source:sources(slug, name)",
    )
    .eq("id", jobId)
    .maybeSingle();
  if (error) fail("ingestion_jobs", error);
  return data;
}

export async function listJobChanges(jobId: string, limit = 1000) {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("entity_revisions")
    .select(
      "id, actor, reason, changes, created_at, entity:entities(public_id, kind, name, status), extraction:extractions!inner(job_id)",
    )
    .eq("extraction.job_id", jobId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("entity_revisions", error);
  return data ?? [];
}

export async function listRecentRevisions(limit = 100) {
  const supabase = await adminClient();
  const { data, error } = await supabase
    .from("entity_revisions")
    .select("id, actor, reason, changes, created_at, entity:entities(public_id, name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("entity_revisions", error);
  return data ?? [];
}

export async function listOptions() {
  const supabase = await adminClient();
  const [cities, categories] = await Promise.all([
    supabase.from("cities").select("slug, name").order("sort_order"),
    supabase.from("categories").select("kind, slug, name").order("sort_order"),
  ]);
  if (cities.error) fail("cities", cities.error);
  if (categories.error) fail("categories", categories.error);
  return { cities: cities.data ?? [], categories: categories.data ?? [] };
}

export interface ReviewFilter {
  reason?: string;
  kind?: string;
  source?: string;
}

export interface ReviewRow {
  id: string;
  reason: string;
  created_at: string;
  entity_public_id: string;
  entity_name: string;
  entity_kind: string;
  source_slug: string | null;
  source_name: string | null;
  total_count: number;
}

export async function listReviews(filter: ReviewFilter, limit = 50, offset = 0) {
  const supabase = await adminClient();
  const { data, error } = await supabase.rpc("admin_list_reviews", {
    p_reason: filter.reason || null,
    p_kind: filter.kind || null,
    p_source: filter.source || null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) fail("admin_list_reviews", error);
  const items = (data ?? []) as ReviewRow[];
  return { items, total: Number(items[0]?.total_count ?? 0) };
}

export async function listReviewSources() {
  const supabase = await adminClient();
  const { data, error } = await supabase.rpc("admin_review_sources");
  if (error) fail("admin_review_sources", error);
  return (data ?? []) as { slug: string; name: string; open_count: number }[];
}
