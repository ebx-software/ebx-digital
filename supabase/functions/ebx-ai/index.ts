// Supabase Edge Function: real AI via server-side secret only.
// Set secret in Supabase: AI_API_KEY (never in frontend/GitHub).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type"};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:cors});
  const {tool, input, consent} = await req.json().catch(()=>({}));
  if (!tool || !input || consent !== true) return Response.json({error:"consent and input required"},{status:400,headers:cors});
  const key = Deno.env.get("AI_API_KEY");
  if (!key) return Response.json({error:"AI not configured"},{status:503,headers:cors});
  const prompt = `EBX DIGITAL tool=${tool}. Input=${JSON.stringify(input).slice(0,4000)}. Reply Arabic, factual, no invented prices/claims.`;
  const r = await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Authorization":`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4o-mini",messages:[{role:"user",content:prompt}]})});
  const data = await r.json();
  const output = {text: data?.choices?.[0]?.message?.content ?? ""};
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  await supabase.from("tool_results").insert({tool,input,output,consent:true});
  return Response.json(output,{headers:cors});
});
