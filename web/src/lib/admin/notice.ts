import type { AlertTone } from "@/components";

export type NoticeTone = "success" | "error" | "info";

export function notice(tone: NoticeTone, message: string, errors: string[] = []): string {
  const params = new URLSearchParams({ tone, message });
  for (const e of errors) params.append("error", e);
  return params.toString();
}

export interface Notice {
  tone: AlertTone;
  message: string;
  errors: string[];
}

export function readNotice(params: Readonly<Record<string, string | string[] | undefined>>): Notice | null {
  const message = typeof params.message === "string" ? params.message.slice(0, 300) : "";
  if (!message) return null;
  const tone = params.tone === "success" || params.tone === "error" || params.tone === "info" ? params.tone : "info";
  const raw = params.error;
  const errors = (raw === undefined ? [] : typeof raw === "string" ? [raw] : raw).map((e) => e.slice(0, 300)).slice(0, 20);
  return { tone, message, errors };
}
