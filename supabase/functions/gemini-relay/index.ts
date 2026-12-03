// Forwards the Yumlly API's food analysis calls to Google from a supported region, for the times
// Google refuses the API server's own address. Only the API server can use it: it must present
// the token stored in the app_secrets table. The Gemini key travels with each request and is
// never stored here, and nothing is logged.

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";

async function expectedToken(): Promise<string | null> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(`${url}/rest/v1/app_secrets?name=eq.gemini_relay&select=value`, {
    headers: { apikey: key!, authorization: `Bearer ${key}` }
  });
  if (!res.ok) {
    console.error(`token lookup failed: HTTP ${res.status}`);
    return null;
  }
  const rows = (await res.json()) as Array<{ value: string }>;
  return rows[0]?.value ?? null;
}

function matches(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 421 rather than 401/403, so the API server never mistakes a relay problem for a bad Gemini key.
const refuse = (status: number, message: string) => new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return refuse(405, "POST only");
  const given = req.headers.get("x-relay-token");
  if (!given) return refuse(421, "relay token missing");
  const token = await expectedToken();
  if (!token || !matches(given, token)) return refuse(421, "relay token rejected");

  const upstream = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": req.headers.get("x-goog-api-key") ?? "",
      "api-revision": req.headers.get("api-revision") ?? ""
    },
    body: await req.arrayBuffer()
  });
  return new Response(upstream.body, { status: upstream.status, headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" } });
});
