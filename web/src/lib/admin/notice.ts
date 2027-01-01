import type { AlertTone } from "@/components";

export type NoticeTone = "success" | "error" | "info";

export const NOTICE_COOKIE = "admin_notice";
export const NOTICE_MAX_AGE = 60;

export interface Notice {
  tone: AlertTone;
  message: string;
  errors: string[];
}

export function encodeNotice(tone: NoticeTone, message: string, errors: string[] = []): string {
  return encodeURIComponent(JSON.stringify({ tone, message: message.slice(0, 300), errors: errors.slice(0, 20).map((e) => e.slice(0, 300)) }));
}

export function decodeNotice(raw: string | undefined): Notice | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { tone, message, errors } = value as Record<string, unknown>;
  if (typeof message !== "string" || !message) return null;
  return {
    tone: tone === "success" || tone === "error" || tone === "info" ? tone : "info",
    message: message.slice(0, 300),
    errors: Array.isArray(errors) ? errors.filter((e): e is string => typeof e === "string").slice(0, 20) : [],
  };
}

export interface SentForm {
  message: string | null;
  errors: string[];
  values: Record<string, string>;
  times: number;
}

export const NOTHING_SENT: SentForm = { message: null, errors: [], values: {}, times: 0 };

export function sentBack(form: FormData, { message, errors }: { message: string | null; errors: string[] }, times: number): SentForm {
  const typed = [...form].filter((entry): entry is [string, string] => typeof entry[1] === "string" && !entry[0].startsWith("$"));
  return { message, errors, values: Object.fromEntries(typed), times: times + 1 };
}

export function trustedOrigin(origin: string | null, siteUrl: string): string {
  const site = siteUrl.replace(/\/+$/, "");
  if (origin && (origin === site || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) return origin;
  return site;
}
