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

    console.log("notify-request", JSON.stringify(results));
    return Response.json({ ok: true, results });
  },
};
