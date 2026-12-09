"use client";

import { useEffect } from "react";
import { NOTICE_COOKIE } from "@/lib/admin/notice";

export function ClearNotice() {
  useEffect(() => {
    document.cookie = `${NOTICE_COOKIE}=; Path=/admin; Max-Age=0; SameSite=Lax`;
  }, []);
  return null;
}
