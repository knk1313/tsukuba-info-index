import { visitCountResponse } from "@/lib/visit-count";

export function GET(request: Request): Response {
  return visitCountResponse("off", request);
}
