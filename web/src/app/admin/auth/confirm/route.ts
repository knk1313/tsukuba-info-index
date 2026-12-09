import { NextResponse, type NextRequest } from "next/server";
import { confirmedIsAdmin } from "@/lib/admin/actions";
import { notice } from "@/lib/admin/notice";
import { adminClient } from "@/lib/admin/server-client";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const login = new URL("/admin/login", request.nextUrl.origin);
  if (!code) {
    login.search = notice("error", "ログインのリンクが正しくありません。もう一度送ってください。");
    return NextResponse.redirect(login);
  }
  const supabase = await adminClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    login.search = notice("error", "ログインのリンクの期限が切れています。もう一度送ってください。");
    return NextResponse.redirect(login);
  }
  if (!(await confirmedIsAdmin())) {
    login.search = notice("error", "このアカウントには管理画面を使う権限がありません。");
    return NextResponse.redirect(login);
  }
  return NextResponse.redirect(new URL("/admin", request.nextUrl.origin));
}
