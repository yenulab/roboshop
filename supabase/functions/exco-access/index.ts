import { createClient } from "npm:@supabase/supabase-js@2.121.0";

const projectUrl = Deno.env.get("SUPABASE_URL")!;
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const adminKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!adminKey) throw new Error("Supabase secret key is not configured.");

const admin = createClient(projectUrl, adminKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const allowedOrigins = new Set(["https://yenulab.github.io","http://localhost:5500","http://127.0.0.1:5500"]);
function headers(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://yenulab.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}
function reply(origin: string | null, status: number, data: Record<string, unknown>) {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}
function hex(bytes: Uint8Array) { return Array.from(bytes, b => b.toString(16).padStart(2,"0")).join(""); }
async function digest(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
}
async function listUserByEmail(email: string) {
  const {data,error}=await admin.auth.admin.listUsers({page:1,perPage:1000});
  if(error) throw error;
  return data.users.find(u=>(u.email??"").toLowerCase()===email.toLowerCase())??null;
}
Deno.serve(async req=>{
  const origin=req.headers.get("Origin");
  if(req.method==="OPTIONS") return new Response("ok",{headers:headers(origin)});
  if(req.method!=="POST") return reply(origin,405,{error:"Method not allowed."});
  try{
    const body=await req.json();
    const action=String(body.action??"");
    if(action==="generate-code"){
      const token=(req.headers.get("Authorization")??"").replace(/^Bearer\s+/i,"");
      if(!token) return reply(origin,401,{error:"Sir sign-in is required."});
      const {data:authData,error:authError}=await admin.auth.getUser(token);
      if(authError||!authData.user||authData.user.app_metadata?.role!=="sir")
        return reply(origin,403,{error:"Only Sir can create an EXCO setup code."});
      const email=String(body.email??"").trim().toLowerCase();
      if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return reply(origin,400,{error:"Enter a valid shared EXCO email address."});
      const {data:current,error:readError}=await admin.from("staff_access").select("*").eq("singleton",true).single();
      if(readError) throw readError;
      if(current.activated_at&&current.exco_email&&current.exco_email!==email)
        return reply(origin,409,{error:"The shared EXCO email is already activated. Keep the same email and generate a password reset code, or ask the project owner to arrange an email change."});
      const existing=await listUserByEmail(email);
      if(existing&&existing.app_metadata?.role!=="exco")
        return reply(origin,409,{error:"That email is already used by a non-EXCO account. Choose a different shared EXCO email."});
      const code=hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase();
      const expiresAt=new Date(Date.now()+24*60*60*1000).toISOString();
      const {error:saveError}=await admin.from("staff_access").update({
        exco_email:email,activation_code_hash:await digest(code),activation_expires_at:expiresAt,
        activation_attempts:0,updated_at:new Date().toISOString()
      }).eq("singleton",true);
      if(saveError) throw saveError;
      return reply(origin,200,{ok:true,email,setup_code:code,expires_at:expiresAt,
        mode:current.activated_at?"password_reset":"first_setup",
        message:"Show this code to the EXCO team once. It expires in 24 hours."});
    }
    if(action==="activate"){
      const email=String(body.email??"").trim().toLowerCase();
      const code=String(body.code??"").trim().toUpperCase();
      const password=String(body.password??"");
      if(!email||!code||code.length!==32||password.length<12||password.length>128)
        return reply(origin,400,{error:"Enter the shared email, the 32-character setup code and a password of at least 12 characters."});
      const {data:current,error:readError}=await admin.from("staff_access").select("*").eq("singleton",true).single();
      if(readError) throw readError;
      const valid=current.exco_email===email&&current.activation_code_hash===await digest(code)&&
        current.activation_expires_at&&new Date(current.activation_expires_at).getTime()>Date.now()&&
        Number(current.activation_attempts??0)<8;
      if(!valid){
        await admin.from("staff_access").update({activation_attempts:Number(current.activation_attempts??0)+1,updated_at:new Date().toISOString()}).eq("singleton",true);
        return reply(origin,400,{error:"The email or setup code is incorrect, expired, or has reached its attempt limit. Ask Sir for a new code."});
      }
      const existing=await listUserByEmail(email);
      let userId:string;
      if(existing){
        if(existing.app_metadata?.role!=="exco") return reply(origin,409,{error:"This email is already attached to another staff role."});
        const {data,error}=await admin.auth.admin.updateUserById(existing.id,{password});
        if(error) throw error;
        userId=data.user.id;
      }else{
        const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{role:"exco"}});
        if(error) throw error;
        userId=data.user.id;
      }
      const {error:finishError}=await admin.from("staff_access").update({
        activation_code_hash:null,activation_expires_at:null,activation_attempts:0,
        activated_at:current.activated_at??new Date().toISOString(),updated_at:new Date().toISOString()
      }).eq("singleton",true);
      if(finishError) throw finishError;
      return reply(origin,200,{ok:true,email,user_id:userId,
        message:"The shared EXCO password is now set. Every EXCO member uses this same email and password."});
    }
    return reply(origin,400,{error:"Unknown action."});
  }catch(error){
    console.error("exco-access error:",error);
    return reply(origin,500,{error:"The EXCO setup could not be completed. Please try again or contact the project administrator."});
  }
});