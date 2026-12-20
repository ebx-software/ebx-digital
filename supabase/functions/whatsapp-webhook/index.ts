// EBX DIGITAL WhatsApp AI assistant webhook.
// Secrets: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_RECIPIENT,
// WHATSAPP_VERIFY_TOKEN, AI_API_KEY (NovAI). SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are injected by Supabase automatically.
// Flow: customer WhatsApp message -> save -> AI reply -> task for the
// software team -> notify Eissa. Money/price/delivery commitments are
// never made by the AI; those stay with Eissa.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const plain = (s: unknown, n = 1500) => String(s ?? "").slice(0, n);

async function dbInsert(table: string, row: Record<string, unknown>) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return { ok: false, error: "no_supabase_env" };
  const res = await fetch(`${url}/rest/v1/${table}`, {
    method: "POST",
    headers: {
      apikey: key,
      "content-type": "application/json",
      prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  }).catch(() => null);
  return { ok: !!res?.ok, status: res?.status ?? 0, error: res && !res.ok ? (await res.text()).slice(0, 300) : undefined };
}

async function sendWhatsApp(to: string, body: string) {
  const token = Deno.env.get("WHATSAPP_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId || !to) return { ok: false, error: "not_configured" };
  const res = await fetch(
    `https://graph.facebook.com/v25.0/${phoneId}/messages`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body: plain(body, 3500) },
      }),
    },
  ).catch(() => null);
  return { ok: !!res?.ok, status: res?.status ?? 0, error: res && !res.ok ? (await res.text()).slice(0, 300) : undefined };
}

async function aiReply(customerText: string, senderName: string) {
  const key = Deno.env.get("AI_API_KEY");
  const fallback =
    "أهلًا بيك، معاك عيسى من EBX DIGITAL. رسالتك وصلتني. ابعتلي اسم نشاطك والخدمة اللي محتاجها (محتوى سوشيال ميديا وريلز، صفحة هبوط أو موقع، إعداد WhatsApp Business) وهرد عليك بالتفاصيل في أسرع وقت.";
  if (!key) return fallback;
  const system =
    "أنت عيسى، صاحب EBX DIGITAL، ترد بنفسك على عملائك في واتساب بالعربية المصرية البسيطة وباختصار، بصيغة المتكلم كأنك أنت اللي بتكتب الرسالة. لا تقل أبدًا إنك مساعد ذكي أو نموذج أو فريق دعم، ولا تذكر أي شركات أو أنظمة داخلية. " +
    "خدماتنا: محتوى سوشيال ميديا وريلز، صفحات هبوط ومواقع، إعداد WhatsApp Business. " +
    "هدفك: الترحيب، فهم طلب العميل، وسؤاله عن المعلومات الناقصة فقط (اسم النشاط، نوع الخدمة، هدفه، وسيلة التواصل). " +
    "ممنوع تمامًا: تحديد سعر، وعد بموعد تسليم، تأكيد دفع، أو ادعاء نتائج مضمونة؛ دي قرارات صاحب العمل وهيتواصل بنفسه. " +
    "لو الطلب واضح ومكتمل، أكد استلامه وقل إنك هتبدأ تجهيزه وهتتواصل معاه للتأكيد.";
  for (const model of ["glm-4.7-flash", "glm-4.1v-thinking-flash"]) {
    try {
      const res = await fetch("https://aiapi-pro.com/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: `اسم العميل: ${plain(senderName, 80)}\nرسالته: ${plain(customerText, 1200)}`,
            },
          ],
          max_tokens: 350,
          temperature: 0.4,
        }),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text === "string" && text.trim()) return plain(text.trim(), 1500);
    } catch {
      // try next model, then fallback
    }
  }
  return fallback;
}

export default {
  fetch: async (req: Request) => {
    const url = new URL(req.url);
    // Meta webhook verification handshake.
    if (req.method === "GET") {
      const mode = url.searchParams.get("hub.mode");
      const token = url.searchParams.get("hub.verify_token");
      const challenge = url.searchParams.get("hub.challenge") ?? "";
      if (
        mode === "subscribe" &&
        token &&
        token === Deno.env.get("WHATSAPP_VERIFY_TOKEN")
      ) {
        return new Response(challenge, { status: 200 });
      }
      return new Response("forbidden", { status: 403 });
    }
    if (req.method !== "POST") return new Response("ok", { status: 200 });

    const body = await req.json().catch(() => ({}));
    const results: unknown[] = [];
    try {
      for (const entry of body.entry ?? []) {
        for (const change of entry.changes ?? []) {
          const value = change.value ?? {};
          const contacts = value.contacts ?? [];
          for (const msg of value.messages ?? []) {
            const from = plain(msg.from, 32);
            const text = plain(msg.text?.body ?? msg.button?.text ?? "", 1500);
            if (!from || !text) continue;
            const senderName = plain(contacts[0]?.profile?.name ?? "", 80);

            const dbIn = await dbInsert("whatsapp_messages", {
              wa_message_id: plain(msg.id, 128),
              sender: from,
              sender_name: senderName,
              body: text,
              direction: "inbound",
            });

            const reply = await aiReply(text, senderName);
            const sent = await sendWhatsApp(from, reply);

            const dbOut = await dbInsert("whatsapp_messages", {
              sender: from,
              sender_name: senderName,
              body: reply,
              direction: "outbound",
            });

            // Route the request to the software team as a real task.
            const dbTask = await dbInsert("ai_tasks", {
              source: "whatsapp",
              customer: senderName || from,
              contact: from,
              request: text,
              ai_reply: reply,
              status: "pending",
              assignee: "ebx-software-team",
            });

            // Notify Eissa (skip when he is the sender himself, e.g. tests).
            const owner = Deno.env.get("WHATSAPP_RECIPIENT") ?? "";
            let ownerNotify: unknown = "skipped_owner_sender";
            if (owner && owner !== from) {
              ownerNotify = await sendWhatsApp(
                owner,
                [
                  "رسالة واتساب جديدة - EBX DIGITAL",
                  "",
                  `من: ${senderName || from}`,
                  `الرقم: ${from}`,
                  `الرسالة: ${plain(text, 700)}`,
                  "",
                  "الرد الآلي اللي اتبعت:",
                  plain(reply, 700),
                  "",
                  `حالة الرد على العميل: ${sent.ok ? "اتبعت" : "ما اتبعتش"} (${sent.status ?? 0})`,
                  `حفظ الرسالة: ${dbIn.ok ? "تمام" : "فشل"} | حفظ الرد: ${dbOut.ok ? "تمام" : "فشل"} | تسجيل المهمة: ${dbTask.ok ? "تمام" : "فشل"}`,
                  "السعر وموعد التسليم والدفع قرارك أنت.",
                ].join("\n"),
              );
            }
            results.push({ from, sent, ownerNotify, dbIn, dbOut, dbTask });
          }
        }
      }
    } catch (e) {
      results.push({ error: plain((e as Error)?.message, 200) });
    }
    // Always 200 so Meta does not retry-storm.
    return Response.json({ ok: true, results });
  },
};
