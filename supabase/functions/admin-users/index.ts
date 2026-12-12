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

function parseExpiry(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Zgjidh një datë të vlefshme.");
  const selectedDate = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(selectedDate.getTime()) || selectedDate.toISOString().slice(0, 10) !== date) {
    throw new Error("Zgjidh një datë të vlefshme.");
  }
  const offsetLabel = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Tirane",
    timeZoneName: "longOffset",
  }).formatToParts(selectedDate).find((part) => part.type === "timeZoneName")?.value ?? "GMT+00:00";
  const offset = offsetLabel.match(/GMT([+-])(\d{2}):(\d{2})/);
  const offsetMinutes = offset ? (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === "+" ? 1 : -1) : 0;
  const nextDay = new Date(`${date}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  const timestamp = new Date(nextDay.getTime() - offsetMinutes * 60_000 - 1);
  if (timestamp.getTime() <= Date.now()) throw new Error("Data e aksesit duhet të jetë në të ardhmen.");
  return timestamp.toISOString();
}

Deno.serve(async (request) => {
  const headers = responseHeaders(request.headers.get("Origin"));
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return Response.json({ error: "Server configuration is missing." }, { status: 500, headers });

  const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const accessToken = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!accessToken) return Response.json({ error: "Sign in is required." }, { status: 401, headers });
  const { data: { user }, error: userError } = await adminClient.auth.getUser(accessToken);
  if (userError || !user) return Response.json({ error: "Invalid session." }, { status: 401, headers });
  const { data: profile } = await adminClient.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin) return Response.json({ error: "Admin access is required." }, { status: 403, headers });

  try {
    const body = await request.json();
    const expiry = body.action === "create_user" || body.action === "set_access"
      ? parseExpiry(body.expiresOn)
      : null;
    const { data: fields, error: fieldsError } = await adminClient.from("fields").select("id");
    if (fieldsError) throw fieldsError;
    if (!fields?.length) throw new Error("Nuk u gjet asnjë fushë studimi.");

    const fieldId = String(body.fieldId ?? "");
    if ((body.action === "create_user" || body.action === "set_access") && !fields.some((field) => field.id === fieldId)) {
      throw new Error("Zgjidh nje pakete te vlefshme.");
    }

    if (body.action === "create_user") {
      const username = String(body.username ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error("Username duhet të ketë 3–32 shkronja, numra, pikë, vijë ose underscore.");
      if (password.length < 8) throw new Error("Kodi i hyrjes duhet të ketë të paktën 8 karaktere.");
      const { data: existing } = await adminClient.from("profiles").select("id").eq("username", username).maybeSingle();
      if (existing) throw new Error("Ky username është përdorur. Zgjidh një tjetër.");
      const internalEmail = `${username}@users.mentora-mjekesi.invalid`;
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: internalEmail,
        password,
        email_confirm: true,
      });
      if (createError) throw createError;

      const { error: usernameError } = await adminClient.from("profiles").update({ username }).eq("id", created.user.id);
      if (usernameError) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        throw usernameError;
      }

      const { error: grantError } = await adminClient.from("user_field_access").upsert(
        [{ user_id: created.user.id, field_id: fieldId, expires_at: expiry, granted_by: user.id }],
        { onConflict: "user_id,field_id" },
      );
      if (grantError) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        throw grantError;
      }
      return Response.json({ username, password, fieldId, expiresAt: expiry }, { headers });
    }

    if (body.action === "set_access") {
      if (!body.userId) throw new Error("Përdoruesi nuk u specifikua.");
      const { error } = await adminClient.from("user_field_access").upsert(
        [{ user_id: body.userId, field_id: fieldId, expires_at: expiry, granted_by: user.id }],
        { onConflict: "user_id,field_id" },
      );
      if (error) throw error;
      const { error: otherAccessError } = await adminClient.from("user_field_access")
        .delete()
        .eq("user_id", body.userId)
        .neq("field_id", fieldId);
      if (otherAccessError) throw otherAccessError;
      return Response.json({ ok: true }, { headers });
    }

    if (body.action === "revoke_access") {
      if (!body.userId) throw new Error("Përdoruesi nuk u specifikua.");
      const { error } = await adminClient.from("user_field_access").delete().eq("user_id", body.userId);
      if (error) throw error;
      return Response.json({ ok: true }, { headers });
    }

    if (body.action === "reset_password") {
      const targetUserId = String(body.userId ?? "");
      const password = String(body.password ?? "");
      if (!targetUserId) throw new Error("Përdoruesi nuk u specifikua.");
      if (!/^[A-Za-z0-9]{8}$/.test(password)) throw new Error("Fjalëkalimi i ri duhet të ketë 8 karaktere.");
      const { data: targetProfile, error: targetError } = await adminClient.from("profiles")
        .select("is_admin")
        .eq("id", targetUserId)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!targetProfile) throw new Error("Përdoruesi nuk u gjet.");
      if (targetProfile.is_admin) throw new Error("Fjalëkalimi i llogarisë admin nuk mund të ndryshohet këtu.");
      const { error } = await adminClient.auth.admin.updateUserById(targetUserId, { password });
      if (error) throw error;
      return Response.json({ ok: true }, { headers });
    }

    if (body.action === "delete_user") {
      if (!body.userId) throw new Error("Përdoruesi nuk u specifikua.");
      if (body.userId === user.id) throw new Error("Nuk mund ta fshish llogarinë tënde admin.");
      const { data: targetProfile, error: targetError } = await adminClient
        .from("profiles")
        .select("is_admin")
        .eq("id", body.userId)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!targetProfile) throw new Error("Përdoruesi nuk u gjet.");
      if (targetProfile.is_admin) throw new Error("Nuk mund të fshish një llogari admin.");
      const { error } = await adminClient.auth.admin.deleteUser(body.userId);
      if (error) throw error;
      return Response.json({ ok: true }, { headers });
    }

    return Response.json({ error: "Unknown action." }, { status: 400, headers });
  } catch (error) {
    return Response.json({ error: error.message ?? "Veprimi dështoi." }, { status: 400, headers });
  }
});
