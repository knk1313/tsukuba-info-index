import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { retryingFetch } from "./retrying-fetch";
import { SITE } from "@/site";

let client: SupabaseClient | null = null;

export function publicClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_ANON_KEY を設定してください（.env.example を参照）");
  }
  client = createClient(url, key, {
    auth: { persistSession: false },
    db: { schema: SITE.schema as "public", retry: false },
    global: { fetch: retryingFetch() },
  });
  return client;
}
