import "server-only";
import { redirect } from "next/navigation";
import { adminClient } from "./server-client";

export const LOGIN_PATH = "/admin/login";

export function isAdminClaims(claims: Record<string, unknown> | null | undefined): boolean {
  const metadata = claims?.app_metadata as Record<string, unknown> | undefined;
  return metadata?.role === "admin";
}

export async function currentAdmin(): Promise<{ id: string; email: string | null } | null> {
  const supabase = await adminClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as Record<string, unknown> | undefined;
  if (!claims || !isAdminClaims(claims)) return null;
  return { id: String(claims.sub), email: typeof claims.email === "string" ? claims.email : null };
}

export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) redirect(LOGIN_PATH);
  return admin;
}
