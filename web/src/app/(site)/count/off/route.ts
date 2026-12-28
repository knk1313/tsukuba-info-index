import type { NextRequest } from "next/server";
import { visitCountResponse } from "@/lib/visit-count";

export function GET(request: NextRequest): Response {
  return visitCountResponse("off", request.nextUrl.searchParams.get("to"));
}
