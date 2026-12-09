export function isAdminClaims(claims: Record<string, unknown> | null | undefined): boolean {
  const metadata = claims?.app_metadata as Record<string, unknown> | undefined;
  return metadata?.role === "admin";
}
