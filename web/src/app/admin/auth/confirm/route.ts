import { NextResponse, type NextRequest } from "next/server";
import { confirmedIsAdmin } from "@/lib/admin/actions";
import { NOTICE_COOKIE_OPTIONS } from "@/lib/admin/flash";
import { NOTICE_COOKIE, encodeNotice } from "@/lib/admin/notice";
import { adminClient } from "@/lib/admin/server-client";

function toLogin(request: NextRequest, message: string) {
  const response = NextResponse.redirect(new URL("/admin/login", request.nextUrl.origin));
  response.cookies.set(NOTICE_COOKIE, encodeNotice("error", message), NOTICE_COOKIE_OPTIONS);
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return toLogin(request, "ログインのリンクが正しくありません。もう一度送ってください。");
  const supabase = await adminClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return toLogin(request, "ログインのリンクの期限が切れています。もう一度送ってください。");
  if (!(await confirmedIsAdmin())) return toLogin(request, "このアカウントには管理画面を使う権限がありません。");
  return NextResponse.redirect(new URL("/admin", request.nextUrl.origin));
}
