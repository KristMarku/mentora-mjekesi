import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const allowedOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function responseHeaders(origin: string | null) {
  return {
    ...corsHeaders,
    "Access-Control-Allow-Origin": origin && allowedOrigins.includes(origin) ? origin : "null",
    "Vary": "Origin",
  };
}

Deno.serve(async (request) => {
  const headers = responseHeaders(request.headers.get("Origin"));
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers });

  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const serviceKey = secretKeys ? JSON.parse(secretKeys).default : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publishableKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  const publicKey = publishableKeys ? JSON.parse(publishableKeys).default : Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !serviceKey || !publicKey) {
    return Response.json({ error: "Server configuration is missing." }, { status: 500, headers });
  }

  try {
    const { username: rawUsername, password } = await request.json();
    const username = String(rawUsername ?? "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username) || typeof password !== "string") {
      return Response.json({ error: "Username ose fjalëkalimi nuk është i saktë." }, { status: 401, headers });
    }

    const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const publicClient = createClient(url, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: profile } = await adminClient.from("profiles").select("email").eq("username", username).maybeSingle();
    if (!profile?.email) {
      return Response.json({ error: "Username ose fjalëkalimi nuk është i saktë." }, { status: 401, headers });
    }

    const { data, error } = await publicClient.auth.signInWithPassword({ email: profile.email, password });
    if (error || !data.session) {
      return Response.json({ error: "Username ose fjalëkalimi nuk është i saktë." }, { status: 401, headers });
    }

    return Response.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    }, { headers });
  } catch {
    return Response.json({ error: "Username ose fjalëkalimi nuk është i saktë." }, { status: 401, headers });
  }
});
