// Secrets (Supabase Edge Functions > Secrets, never in Git):
// WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_RECIPIENT,
// TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID,
// optional WEBHOOK_SECRET, RESEND_API_KEY, NOTIFY_EMAIL, NOTIFY_FROM.
// Database Webhook: project_requests INSERT -> this function.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]!));

const plain = (s: unknown) => String(s ?? "").slice(0, 900);

export default {
  fetch: async (req: Request) => {
    const secret = Deno.env.get("WEBHOOK_SECRET");
    if (secret && req.headers.get("x-webhook-secret") !== secret) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const r = body.record ?? body;
    if (body.type && body.type !== "INSERT") {
      return Response.json({ ok: true, skipped: true });
    }

    const lines = [
      "طلب مشروع جديد - EBX DIGITAL",
      "",
      `الاسم: ${plain(r.name)}`,
      `النشاط: ${plain(r.business)}`,
      `البريد: ${plain(r.email)}`,
      `الخدمة: ${plain(r.service)}`,
      `الرسالة: ${plain(r.message)}`,
      `الوقت: ${plain(r.created_at)}`,
      `المعرف: ${plain(r.id)}`,
    ];
    const text = lines.join("\n");
    const htmlText = lines.map(esc).join("\n");
    const results: Record<string, unknown> = {};

    // WhatsApp Cloud API
    const waToken = Deno.env.get("WHATSAPP_TOKEN");
    const waPhoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
    const waRecipient = Deno.env.get("WHATSAPP_RECIPIENT");
    if (waToken && waPhoneId && waRecipient) {
      const url = `https://graph.facebook.com/v25.0/${waPhoneId}/messages`;
      const headers = {
        authorization: `Bearer ${waToken}`,
        "content-type": "application/json",
      };
      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: waRecipient,
            type: "text",
            text: { preview_url: false, body: text.slice(0, 3900) },
          }),
        });
        const data = await res.json().catch(() => ({}));
        results.whatsapp = { status: res.status, ok: res.ok, data };

        // If the 24-hour customer-service window is closed, fall back to the
        // standard hello_world template so Eissa still gets an alert on WhatsApp.
        if (!res.ok) {
          const tpl = await fetch(url, {
            method: "POST",
            headers,
            body: JSON.stringify({
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: waRecipient,
              type: "template",
              template: { name: "hello_world", language: { code: "en_US" } },
            }),
          });
          const tplData = await tpl.json().catch(() => ({}));
          results.whatsapp_template_fallback = {
            status: tpl.status,
            ok: tpl.ok,
            data: tplData,
          };
        }
      } catch (e) {
        results.whatsapp = { ok: false, error: String(e) };
      }
    } else {
      results.whatsapp = "not_configured";
    }

    // Telegram
    const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const chat = Deno.env.get("TELEGRAM_CHAT_ID");
    if (token && chat) {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: htmlText, parse_mode: "HTML" }),
      });
      results.telegram = { status: res.status, ok: res.ok };
    } else {
      results.telegram = "not_configured";
    }

    // Email via Resend (optional)
    const rk = Deno.env.get("RESEND_API_KEY");
    const to = Deno.env.get("NOTIFY_EMAIL");
    if (rk && to) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${rk}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: Deno.env.get("NOTIFY_FROM") ?? "EBX DIGITAL <onboarding@resend.dev>",
          to: [to],
          subject: "طلب مشروع جديد - EBX DIGITAL",
          text,
        }),
      });
      results.email = { status: res.status, ok: res.ok };
    } else {
      results.email = "not_configured";
    }

    // AI routing: turn the website request into an execution brief for the
    // software team, save it as a task, and send the brief to Eissa.
    // Price / delivery date / payment decisions stay with Eissa.
    try {
      const aiKey = Deno.env.get("AI_API_KEY");
      let brief = "";
      if (aiKey) {
        for (const model of ["glm-4.7-flash", "glm-4.1v-thinking-flash"]) {
          const res = await fetch("https://aiapi-pro.com/v1/chat/completions", {
            method: "POST",
            headers: {
              authorization: `Bearer ${aiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model,
              messages: [
                {
                  role: "system",
                  content:
                    "أنت منسق تنفيذ في EBX DIGITAL. حوّل طلب العميل إلى بريف تنفيذ مختصر بالعربية: فهم الطلب، المعلومات الناقصة، خطوات التنفيذ بالترتيب، مين ينفذ كل خطوة (تصميم/محتوى/برمجة/مراجعة)، ونقطة قرار صاحب العمل (السعر وموعد التسليم والدفع). لا تخترع معلومات ولا تحدد سعرًا أو موعدًا.",
                },
                { role: "user", content: text.slice(0, 2500) },
              ],
              max_tokens: 600,
              temperature: 0.3,
            }),
          }).catch(() => null);
          if (!res?.ok) continue;
          const data = await res.json().catch(() => null);
          const t = data?.choices?.[0]?.message?.content;
          if (typeof t === "string" && t.trim()) {
            brief = t.trim().slice(0, 3000);
            break;
          }
        }
      }
      if (!brief) {
        brief =
          "بريف تنفيذ يدوي: مراجعة الطلب، التواصل مع العميل لتأكيد التفاصيل، قرار السعر وموعد التسليم من صاحب العمل، ثم التنفيذ والمراجعة والتسليم.";
      }

      const sbUrl = Deno.env.get("SUPABASE_URL");
      const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (sbUrl && sbKey) {
        const ins = await fetch(`${sbUrl}/rest/v1/ai_tasks`, {
          method: "POST",
          headers: {
            apikey: sbKey,
            "content-type": "application/json",
            prefer: "return=minimal",
          },
          body: JSON.stringify({
            source: "website",
            customer: plain(r.name),
            contact: plain(r.email),
            request: text.slice(0, 3500),
            brief,
            status: "pending",
            assignee: "ebx-software-team",
          }),
        }).catch(() => null);
        results.ai_task = { ok: !!ins?.ok, status: ins?.status ?? 0, error: ins && !ins.ok ? (await ins.text()).slice(0, 300) : undefined };
      }

      if (waToken && waPhoneId && waRecipient) {
        const res = await fetch(
          `https://graph.facebook.com/v25.0/${waPhoneId}/messages`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${waToken}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: waRecipient,
              type: "text",
              text: {
                preview_url: false,
                body: `بريف تنفيذ الطلب - EBX DIGITAL\n\n${brief}`.slice(0, 3900),
              },
            }),
          },
        ).catch(() => null);
        results.whatsapp_brief = { ok: !!res?.ok, status: res?.status ?? 0 };
      }
    } catch (e) {
      results.ai_routing = { ok: false, error: String(e).slice(0, 200) };
    }

    console.log("notify-request", JSON.stringify(results));
    return Response.json({ ok: true, results });
  },
};
