// Secrets (Supabase Edge Functions > Secrets, never in Git): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
// optional WEBHOOK_SECRET, RESEND_API_KEY, NOTIFY_EMAIL, NOTIFY_FROM.
// Database Webhook: project_requests INSERT -> this function.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const esc=(s:unknown)=>String(s??"").replace(/[<>&]/g,(c)=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[c]!));
export default { fetch: async (req: Request) => {
  const secret=Deno.env.get("WEBHOOK_SECRET");
  if(secret && req.headers.get("x-webhook-secret")!==secret) return Response.json({error:"unauthorized"},{status:401});
  const body=await req.json().catch(()=>({}));
  const r=body.record??body;
  if(body.type && body.type!=="INSERT") return Response.json({ok:true,skipped:true});
  const text=["طلب مشروع جديد - EBX DIGITAL","",`الاسم: ${esc(r.name)}`,`النشاط: ${esc(r.business)}`,`البريد: ${esc(r.email)}`,`الخدمة: ${esc(r.service)}`,`الرسالة: ${esc(r.message)}`,`الوقت: ${esc(r.created_at)}`,`المعرف: ${esc(r.id)}`].join("\n");
  const results:Record<string,unknown>={};
  const token=Deno.env.get("TELEGRAM_BOT_TOKEN"), chat=Deno.env.get("TELEGRAM_CHAT_ID");
  if(token&&chat){ const res=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text,parse_mode:"HTML"})}); results.telegram={status:res.status,ok:res.ok}; } else results.telegram="not_configured";
  const rk=Deno.env.get("RESEND_API_KEY"), to=Deno.env.get("NOTIFY_EMAIL");
  if(rk&&to){ const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:`Bearer ${rk}`,"content-type":"application/json"},body:JSON.stringify({from:Deno.env.get("NOTIFY_FROM")??"EBX DIGITAL <onboarding@resend.dev>",to:[to],subject:"طلب مشروع جديد - EBX DIGITAL",text})}); results.email={status:res.status,ok:res.ok}; } else results.email="not_configured";
  console.log("notify-request",JSON.stringify(results));
  return Response.json({ok:true,results});
}};
