import { llmsText } from "@/lib/seo/llms";

export function GET(): Response {
  return new Response(llmsText(), { headers: { "content-type": "text/markdown; charset=utf-8" } });
}
