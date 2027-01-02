"use server";

import { revalidatePath, updateTag } from "next/cache";
import { PUBLIC_DATA_TAG } from "@/lib/search/cache";
import { siteUrl } from "@/lib/seo/config";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { KINDS } from "@/site/sections";
import { changesFromForm, type EntityKind } from "./changes";
import { flash } from "./flash";
import { sentBack, trustedOrigin, type SentForm } from "./notice";
import { adminClient } from "./server-client";
import { LOGIN_PATH, isAdminClaims, requireAdmin } from "./session";

export interface ActionState {
  ok: boolean;
  message: string | null;
  errors: string[];
}

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function failure(message: string, errors: string[] = []): ActionState {
  return { ok: false, message, errors };
}

async function snapshot(entityId: string) {
  const supabase = await adminClient();
  const { data, error } = await supabase.rpc("admin_snapshot", { p_entity_id: entityId });
  if (error) throw new Error(error.message);
  return { supabase, before: (data ?? {}) as Record<string, unknown> };
}

function refresh() {
  updateTag(PUBLIC_DATA_TAG);
  revalidatePath("/", "layout");
}

export async function requestSignInLink(form: FormData): Promise<void> {
  const email = field(form, "email");
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) {
    await flash("error", "メールアドレスを入れてください。");
    redirect(LOGIN_PATH);
  }
  const origin = trustedOrigin((await headers()).get("origin"), siteUrl());
  const supabase = await adminClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/admin/auth/confirm` },
  });
  await flash("info", "管理者のメールアドレスなら、ログインのリンクを送りました。メールを確かめてください。");
  redirect(LOGIN_PATH);
}

export async function confirmedIsAdmin(): Promise<boolean> {
  const supabase = await adminClient();
  const { data } = await supabase.auth.getClaims();
  if (isAdminClaims(data?.claims as Record<string, unknown> | undefined)) return true;
  await supabase.auth.signOut();
  return false;
}

export async function signOut(): Promise<void> {
  const supabase = await adminClient();
  await supabase.auth.signOut();
  redirect(LOGIN_PATH);
}

export async function approveReview(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const reviewId = field(form, "review_id");
  const entityId = field(form, "entity_id");
  const kind = field(form, "kind") as EntityKind;
  if (!KINDS.includes(kind)) return failure("種類が分かりません。");
  const { supabase, before } = await snapshot(entityId);
  const { changes, errors } = changesFromForm(kind, form, before);
  if (errors.length) return failure("入力を直してください。", errors);
  const { error } = await supabase.rpc("admin_approve_review", {
    p_review_id: reviewId,
    p_changes: Object.keys(changes).length ? changes : null,
    p_note: field(form, "note") || null,
  });
  if (error) return failure(`承認できませんでした：${error.message}。`);
  refresh();
  return { ok: true, message: "承認して公開しました。", errors: [] };
}

export async function rejectReview(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const supabase = await adminClient();
  const { error } = await supabase.rpc("admin_reject_review", {
    p_review_id: field(form, "review_id"),
    p_note: field(form, "note") || null,
  });
  if (error) return failure(`却下できませんでした：${error.message}。`);
  refresh();
  return { ok: true, message: "却下しました。", errors: [] };
}

export async function updateEntity(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const entityId = field(form, "entity_id");
  const kind = field(form, "kind") as EntityKind;
  if (!KINDS.includes(kind)) return failure("種類が分かりません。");
  const { supabase, before } = await snapshot(entityId);
  const { changes, errors } = changesFromForm(kind, form, before);
  if (errors.length) return failure("入力を直してください。", errors);
  if (!Object.keys(changes).length) return { ok: true, message: "変わった項目はありません。", errors: [] };
  const { error } = await supabase.rpc("admin_update_entity", { p_entity_id: entityId, p_changes: changes });
  if (error) return failure(`保存できませんでした：${error.message}。`);
  refresh();
  return { ok: true, message: `${Object.keys(changes).length}項目を保存しました。`, errors: [] };
}

export async function setStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const status = field(form, "status");
  if (!["published", "archived", "pending_review"].includes(status)) return failure("状態が分かりません。");
  const supabase = await adminClient();
  const { error } = await supabase.rpc("admin_set_status", {
    p_entity_id: field(form, "entity_id"),
    p_status: status,
    p_note: field(form, "note") || null,
  });
  if (error) return failure(`状態を変えられませんでした：${error.message}。`);
  refresh();
  return { ok: true, message: "状態を変えました。", errors: [] };
}

export async function createEntity(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const kind = field(form, "kind") as EntityKind;
  if (!KINDS.includes(kind)) return failure("種類が分かりません。");
  const name = field(form, "name");
  if (!name) return failure("名称を入れてください。");
  const { changes, errors } = changesFromForm(kind, form, { name });
  if (errors.length) return failure("入力を直してください。", errors);
  const supabase = await adminClient();
  const { data, error } = await supabase.rpc("admin_create_entity", { p_kind: kind, p_name: name, p_changes: changes });
  if (error) return failure(`登録できませんでした：${error.message}。`);
  refresh();
  redirect(`/admin/entities/${data}`);
}


async function back(path: string, state: ActionState): Promise<never> {
  await flash(state.ok ? "success" : "error", state.message ?? "", state.errors);
  redirect(path);
}

const INITIAL: ActionState = { ok: true, message: null, errors: [] };

function returnPath(form: FormData, fallback: string): string {
  const value = field(form, "return_to");
  return value.startsWith("/admin") ? value : fallback;
}

export async function approveReviewForm(form: FormData): Promise<void> {
  await back(returnPath(form, "/admin"), await approveReview(INITIAL, form));
}

export async function rejectReviewForm(form: FormData): Promise<void> {
  await back(returnPath(form, "/admin"), await rejectReview(INITIAL, form));
}

export async function updateEntityForm(before: SentForm, form: FormData): Promise<SentForm> {
  const state = await updateEntity(INITIAL, form);
  return state.ok ? back(returnPath(form, "/admin/entities"), state) : sentBack(form, state, before.times);
}

export async function setStatusForm(form: FormData): Promise<void> {
  await back(returnPath(form, "/admin/entities"), await setStatus(INITIAL, form));
}

export async function createEntityForm(before: SentForm, form: FormData): Promise<SentForm> {
  return sentBack(form, await createEntity(INITIAL, form), before.times);
}
