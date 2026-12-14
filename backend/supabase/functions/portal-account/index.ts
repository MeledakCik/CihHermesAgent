import { createClient } from "@supabase/supabase-js";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function jsonError(status: number, code: string) {
  return Response.json({ error: code }, { status, headers });
}

function getPublishableKey() {
  const namedKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  if (namedKeys) {
    try {
      const keys = JSON.parse(namedKeys) as Record<string, unknown>;
      if (typeof keys.default === "string") return keys.default;
    } catch {
      return null;
    }
  }

  return Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    ?? Deno.env.get("SUPABASE_ANON_KEY");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return jsonError(405, "method_not_allowed");

  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return jsonError(401, "sign_in_required");

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const publishableKey = getPublishableKey();
  if (!projectUrl || !publishableKey) return jsonError(503, "cloud_not_configured");

  const supabase = createClient(projectUrl, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });

  const { data: { user }, error: userError } = await supabase.auth.getUser(token);
  if (userError || !user) return jsonError(401, "invalid_session");

  const { data: profile, error: profileError } = await supabase
    .from("portal_profiles")
    .select("display_name, access_status, created_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError) return jsonError(503, "account_unavailable");
  if (!profile) return jsonError(404, "profile_not_ready");

  return Response.json({
    id: user.id,
    email: user.email ?? null,
    displayName: profile.display_name,
    accessStatus: profile.access_status,
    createdAt: profile.created_at,
  }, { headers });
});
