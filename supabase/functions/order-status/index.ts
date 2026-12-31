import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const projectUrl = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const serviceKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!serviceKey) throw new Error("Supabase server key is not configured.");
const admin = createClient(projectUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const allowedOrigins = new Set(["https://yenulab.github.io","http://localhost:5500","http://127.0.0.1:5500"]);
function headers(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://yenulab.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function reply(origin: string | null, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: headers(origin) });
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
function normalisePhone(value: string) {
  return value.replace(/\D/g, "");
}
async function registerAttempt(ip: string) {
  const now = new Date();
  const ipHash = await sha256(ip);
  const { data: current, error: readError } = await admin.from("order_tracking_rate_limits")
    .select("window_started_at,attempt_count,blocked_until").eq("ip_hash", ipHash).maybeSingle();
  if (readError) throw readError;
  if (current?.blocked_until && new Date(current.blocked_until).getTime() > now.getTime()) return false;
  const windowExpired = !current ||
    now.getTime() - new Date(current.window_started_at).getTime() > 10 * 60 * 1000 ||
    !!current.blocked_until;
  if (windowExpired) {
    const { error } = await admin.from("order_tracking_rate_limits").upsert({
      ip_hash: ipHash, window_started_at: now.toISOString(), attempt_count: 1, blocked_until: null,
    }, { onConflict: "ip_hash" });
    if (error) throw error;
    return true;
  }
  const nextCount = Number(current.attempt_count || 0) + 1;
  const blockedUntil = nextCount >= 10 ? new Date(now.getTime() + 10 * 60 * 1000).toISOString() : null;
  const { error } = await admin.from("order_tracking_rate_limits").update({
    attempt_count: nextCount, blocked_until: blockedUntil,
  }).eq("ip_hash", ipHash);
  if (error) throw error;
  return !blockedUntil;
}
Deno.serve(async req => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "Method not allowed." });
  if (origin && !allowedOrigins.has(origin)) return reply(origin, 403, { error: "Origin not allowed." });
  try {
    const body = await req.json();
    const orderCode = String(body.order_code ?? "").trim().toUpperCase();
    const phone = String(body.phone ?? "").trim();
    if (!/^RB-[A-F0-9]{8,16}$/.test(orderCode) || phone.length < 5 || phone.length > 30 || !normalisePhone(phone)) {
      return reply(origin, 400, { ok: false, error: "Enter a valid order reference and the contact number used at checkout." });
    }
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") ||
      (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
    if (!await registerAttempt(ip)) {
      return reply(origin, 429, { ok: false, error: "Too many lookup attempts. Please wait 10 minutes and try again." });
    }
    const { data: order, error } = await admin.from("orders")
      .select("order_code,phone,student_name,student_class,items,total,payment_method,payment_status,order_status,created_at")
      .eq("order_code", orderCode).maybeSingle();
    if (error) throw error;
    if (!order || normalisePhone(order.phone) !== normalisePhone(phone)) {
      return reply(origin, 404, { ok: false, error: "Check the order reference and contact number, then try again." });
    }
    const ipHash = await sha256(ip);
    const { error: resetError } = await admin.from("order_tracking_rate_limits")
      .update({ attempt_count: 0, blocked_until: null, window_started_at: new Date().toISOString() })
      .eq("ip_hash", ipHash);
    if (resetError) throw resetError;
    const items = Array.isArray(order.items) ? order.items.map((item: Record<string, unknown>) => ({
      name: String(item.name ?? "Package"), quantity: Number(item.quantity ?? 0),
    })) : [];
    return reply(origin, 200, {
      ok: true,
      order: {
        order_code: order.order_code, student_name: order.student_name,
        student_class: order.student_class, items, total: order.total,
        payment_method: order.payment_method, payment_status: order.payment_status,
        order_status: order.order_status, created_at: order.created_at,
      },
    });
  } catch (error) {
    console.error("order-status error:", error);
    return reply(origin, 500, { ok: false, error: "Order status is temporarily unavailable. Please try again." });
  }
});
