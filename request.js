// EBX DIGITAL request form -> Supabase project_requests + WhatsApp handoff.
// Flow (Eissa, 2026-12-20): customer registers his own WhatsApp number on the
// site, presses send, gets redirected to EBX WhatsApp with the request
// prefilled, confirms sending from his own number, and the AI replies in
// that same chat as Eissa himself.
// EBX_WHATSAPP_NUMBER is the WhatsApp Business Platform (API) number that the
// webhook/AI listens on. Currently Meta's test sender; replace with the real
// registered business number after Meta Step 2 registration. Do NOT point it
// at a personal WhatsApp app number: messages there never reach the AI.
const EBX_SUPABASE_URL = "https://tqehcqaowjvogctdxdmn.supabase.co";
const EBX_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_XsDryMMJO567BTQ1jV4NIQ_b3SC2vjS";
const EBX_WHATSAPP_NUMBER = "15556381366"; // Meta test API sender, swap after real number registration
const EBX_CONTACT_EMAIL = "eissaabdalmwla7@gmail.com";
(function () {
  const summaryBtn = [...document.querySelectorAll("button")].find(b => b.textContent.includes("جهّز ملخص"));
  if (!summaryBtn) return;
  const fields = () => [...document.querySelectorAll("input, select, textarea")]
    .filter(el => !el.dataset.ebx && (el.compareDocumentPosition(summaryBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).slice(-6);
  const wrap = document.createElement("div");
  wrap.dataset.ebx = "1";
  wrap.innerHTML = `<label style="display:block;margin:12px 0 4px">رقم واتساب الخاص بك *</label><input data-ebx="phone" type="tel" inputmode="tel" required placeholder="01xxxxxxxxx" style="width:100%;padding:10px;border-radius:10px">
  <label style="display:block;margin:12px 0 4px">البريد الإلكتروني *</label><input data-ebx="email" type="email" required placeholder="name@example.com" style="width:100%;padding:10px;border-radius:10px">
  <label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input data-ebx="consent" type="checkbox"> أوافق على التواصل معي بخصوص طلبي *</label>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button data-ebx="wa" type="button">إرسال عبر واتساب</button><button data-ebx="send" type="button">إرسال الطلب فعليًا</button><a data-ebx="mail">إرسال عبر البريد</a></div>
  <p data-ebx="status" role="status" aria-live="polite"></p>`;
  summaryBtn.parentElement.insertBefore(wrap, summaryBtn);
  const q = s => wrap.querySelector(`[data-ebx="${s}"]`);
  const normPhone = p => {
    let d = String(p || "").replace(/\D/g, "");
    if (d.startsWith("0020")) d = d.slice(2);
    if (d.startsWith("0")) d = "20" + d.slice(1);
    return d;
  };
  const collect = () => {
    const f = fields(); const v = i => (f[i]?.value || "").trim();
    const phone = normPhone(q("phone").value);
    return { name: v(0), business: v(1), email: q("email").value.trim(), service: v(2), phone,
      message: [v(4), phone && `رقم واتساب العميل: +${phone}`, v(3) && `الباقة: ${v(3)}`, v(5) && `وسيلة التواصل المفضلة: ${v(5)}`].filter(Boolean).join("\n"),
      consent: q("consent").checked };
  };
  const text = d => `طلب مشروع جديد - EBX DIGITAL\nالاسم: ${d.name}\nالنشاط: ${d.business}\nرقم واتساب: +${d.phone}\nالبريد: ${d.email}\nالخدمة: ${d.service}\n${d.message}`;
  const valid = d => d.name && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email) && d.phone.length >= 11 && d.consent;
  const refresh = () => { const d = collect();
    q("mail").href = `mailto:${EBX_CONTACT_EMAIL}?subject=${encodeURIComponent("طلب مشروع جديد - EBX DIGITAL")}&body=${encodeURIComponent(text(d))}`; };
  document.addEventListener("input", refresh); refresh();
  async function save(d) {
    const { phone, ...row } = d;
    const res = await fetch(`${EBX_SUPABASE_URL}/rest/v1/project_requests`, { method: "POST",
      headers: { apikey: EBX_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row) });
    if (!res.ok) throw new Error(await res.text());
  }
  q("wa").addEventListener("click", async () => {
    const d = collect(), st = q("status");
    if (!valid(d)) { st.textContent = "من فضلك أكمل الاسم ورقم واتساب صحيح وبريدًا صحيحًا ووافق على التواصل."; return; }
    q("wa").disabled = true; st.textContent = "جارٍ حفظ طلبك وتحويلك إلى واتساب…";
    try { await save(d); } catch (e) { console.error(e); }
    // Redirect to EBX WhatsApp with the request prefilled; the customer
    // confirms sending from his own number and the AI replies in that chat.
    window.location.href = `https://wa.me/${EBX_WHATSAPP_NUMBER}?text=${encodeURIComponent(text(d))}`;
  });
  q("send").addEventListener("click", async () => {
    const d = collect(), st = q("status");
    if (!valid(d)) { st.textContent = "من فضلك أكمل الاسم ورقم واتساب صحيح وبريدًا صحيحًا ووافق على التواصل."; return; }
    q("send").disabled = true; st.textContent = "جارٍ الإرسال…";
    try {
      await save(d);
      st.textContent = "تم استلام طلبك وحفظه بنجاح. سنوافيك قريبًا.";
    } catch (e) { st.textContent = "تعذر الإرسال الآن. جرّب زر واتساب أو البريد."; console.error(e); }
    finally { q("send").disabled = false; }
  });
})();
