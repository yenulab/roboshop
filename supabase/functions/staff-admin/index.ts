import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const url = Deno.env.get("SUPABASE_URL")!;
const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const secret = keys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!secret) throw new Error("Supabase server key is missing.");
const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
const origins = new Set(["https://yenulab.github.io","http://localhost:5500","http://127.0.0.1:5500"]);
const headers = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && origins.has(origin) ? origin : "https://yenulab.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json",
});
const reply = (origin: string | null, status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: headers(origin) });
const digest = async (v: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v))), b => b.toString(16).padStart(2,"0")).join("");
const validEmail = (v: string) => v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply(origin,405,{error:"Method not allowed."});
  try {
    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "bootstrap-owner") {
      const code = String(body.code ?? "").trim();
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      if (email !== "yenulbanda@gmail.com" || password.length < 12 || password.length > 128 || !code) {
        return reply(origin,400,{error:"Use the configured owner email and a password of at least 12 characters."});
      }
      const {data: control,error: readError} = await admin.from("app_control").select("owner_setup_code_hash,owner_setup_expires_at,owner_created_at").eq("singleton",true).single();
      if (readError) throw readError;
      if (!control.owner_setup_code_hash || control.owner_setup_code_hash !== await digest(code) ||
          !control.owner_setup_expires_at || new Date(control.owner_setup_expires_at).getTime() <= Date.now()) {
        return reply(origin,403,{error:"The one-time setup code is invalid or expired."});
      }
      const {data: listed,error: listError} = await admin.auth.admin.listUsers({page:1,perPage:1000});
      if (listError) throw listError;
      const owner = listed.users.find(u => u.app_metadata?.role === "owner");
      if (!owner) return reply(origin,409,{error:"No existing owner account was found. Contact the project administrator."});
      const {error: updateError} = await admin.auth.admin.updateUserById(owner.id,{
        email, password, email_confirm:true,
        app_metadata:{...owner.app_metadata,role:"owner"}
      });
      if (updateError) throw updateError;
      const {error: finishError} = await admin.from("app_control").update({
        owner_setup_code_hash:null, owner_setup_expires_at:null, owner_setup_attempts:0,
        updated_at:new Date().toISOString()
      }).eq("singleton",true);
      if (finishError) throw finishError;
      return reply(origin,200,{ok:true,message:"Owner account updated. Sign in with the new email and password."});
    }

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i,"");
    if (!token) return reply(origin,401,{error:"Admin sign-in is required."});
    const {data: auth,error: authError} = await admin.auth.getUser(token);
    if (authError || !auth.user || auth.user.app_metadata?.role !== "owner") {
      return reply(origin,403,{error:"Only the Owner/Admin can manage staff accounts."});
    }

    if (action === "list") {
      const {data,error} = await admin.auth.admin.listUsers({page:1,perPage:1000});
      if (error) throw error;
      const staff = data.users.filter(u => ["sir","exco"].includes(String(u.app_metadata?.role ?? "")))
        .map(u => ({id:u.id,email:u.email ?? "",role:u.app_metadata.role,disabled:!!u.banned_until,created_at:u.created_at,last_sign_in_at:u.last_sign_in_at ?? null}));
      return reply(origin,200,{ok:true,staff});
    }
    if (action === "create") {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const role = String(body.role ?? "");
      if (!validEmail(email) || password.length < 12 || password.length > 128 || !["sir","exco"].includes(role)) {
        return reply(origin,400,{error:"Enter a valid email, choose TIC or EXCO, and use a password of at least 12 characters."});
      }
      const {data,error} = await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{role}});
      if (error) return reply(origin,400,{error:error.message});
      return reply(origin,200,{ok:true,staff:{id:data.user.id,email:data.user.email,role,disabled:false,created_at:data.user.created_at}});
    }
    if (action === "update") {
      const id = String(body.id ?? "");
      const email = body.email == null ? undefined : String(body.email).trim().toLowerCase();
      const password = body.password == null ? undefined : String(body.password);
      if (!id || (email !== undefined && !validEmail(email)) || (password !== undefined && (password.length < 12 || password.length > 128)) || (email === undefined && password === undefined)) {
        return reply(origin,400,{error:"Provide a valid account ID and a new email and/or password (password minimum 12 characters)."});
      }
      const {data: current,error: readError} = await admin.auth.admin.getUserById(id);
      if (readError || !current.user || !["sir","exco"].includes(String(current.user.app_metadata?.role ?? ""))) return reply(origin,404,{error:"Staff account not found."});
      const patch: Record<string,unknown> = {};
      if (email !== undefined) { patch.email=email; patch.email_confirm=true; }
      if (password !== undefined) patch.password=password;
      const {data,error} = await admin.auth.admin.updateUserById(id,patch);
      if (error) return reply(origin,400,{error:error.message});
      return reply(origin,200,{ok:true,staff:{id:data.user.id,email:data.user.email,role:data.user.app_metadata?.role}});
    }
    if (action === "disable" || action === "enable") {
      const id = String(body.id ?? "");
      const {data: current,error: readError} = await admin.auth.admin.getUserById(id);
      if (readError || !current.user || !["sir","exco"].includes(String(current.user.app_metadata?.role ?? ""))) return reply(origin,404,{error:"Staff account not found."});
      const {error} = await admin.auth.admin.updateUserById(id,{ban_duration:action === "disable" ? "876000h" : "none"});
      if (error) throw error;
      return reply(origin,200,{ok:true});
    }
    if (action === "delete") {
      const id = String(body.id ?? "");
      const {data: current,error: readError} = await admin.auth.admin.getUserById(id);
      if (readError || !current.user || !["sir","exco"].includes(String(current.user.app_metadata?.role ?? ""))) return reply(origin,404,{error:"Staff account not found."});
      const {error} = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      return reply(origin,200,{ok:true});
    }
    return reply(origin,400,{error:"Unknown action."});
  } catch (error) {
    console.error("staff-admin error:",error);
    return reply(origin,500,{error:"Staff account operation failed. Please try again."});
  }
});