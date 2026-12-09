import "server-only";
import { cookies } from "next/headers";
import { NOTICE_COOKIE, NOTICE_MAX_AGE, encodeNotice, type NoticeTone } from "./notice";

export const NOTICE_COOKIE_OPTIONS = {
  path: "/admin",
  maxAge: NOTICE_MAX_AGE,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  httpOnly: false,
};

export async function flash(tone: NoticeTone, message: string, errors: string[] = []): Promise<void> {
  (await cookies()).set(NOTICE_COOKIE, encodeNotice(tone, message, errors), NOTICE_COOKIE_OPTIONS);
}
