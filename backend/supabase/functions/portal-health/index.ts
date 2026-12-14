const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

Deno.serve((request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") {
    return Response.json({ error: "method_not_allowed" }, { status: 405, headers });
  }

  return Response.json(
    { service: "cikharmes-cloud", status: "ok", version: "0.1.0" },
    { headers },
  );
});
