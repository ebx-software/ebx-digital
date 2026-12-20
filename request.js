// EBX DIGITAL request form -> Supabase project_requests.
// Publishable key is public by design; RLS allows INSERT only, with consent=true.
// Set WHATSAPP_NUMBER (international, digits only) to enable the WhatsApp button.
const EBX_SUPABASE_URL = "https://tqehcqaowjvogctdxdmn.supabase.co";
const EBX_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_XsDryMMJO567BTQ1jV4NIQ_b3SC2vjS";
const EBX_WHATSAPP_NUMBER = ""; // TODO: Eissa to confirm before publishing his number
const EBX_CONTACT_EMAIL = "eissaabdalmwla7@gmail.com";
(function () {
  const summaryBtn = [...document.querySelectorAll("button")].find(b => b.textContent.includes("جهّز ملخص"));
  if (!summaryBtn) return;
  // The six request fields are the last fields before the summary button.
  const fields = () => [...document.querySelectorAll("input, select, textarea")]
    .filter(el => !el.dataset.ebx && (el.compareDocumentPosition(summaryBtn) & Node.DOCUMENT_POSITION_FOLLOWING)).slice(-6);
  const wrap = document.createElement("div");
  wrap.dataset.ebx = "1";
  wrap.innerHTML = `<label style="display:block;margin:12px 0 4px">البريد الإلكتروني *</label><input data-ebx="email" type="email" required placeholder="name@example.com" style="width:100%;padding:10px;border-radius:10px">
  <label style="display:flex;gap:8px;align-items:center;margin:12px 0"><input data-ebx="consent" type="checkbox"> أوافق على التواصل معي بخصوص طلبي *</label>
  <div style="display:flex;gap:10px;flex-wrap:wrap"><button data-ebx="send" type="button">إرسال الطلب فعليًا</button><a data-ebx="wa" target="_blank" rel="noopener" style="display:none">إرسال عبر واتساب</a><a data-ebx="mail">إرسال عبر البريد</a></div>
  <p data-ebx="status" role="status" aria-live="polite"></p>`;
  summaryBtn.parentElement.insertBefore(wrap, summaryBtn);
  const q = s => wrap.querySelector(`[data-ebx="${s}"]`);
  const collect = () => {
    const f = fields(); const v = i => (f[i]?.value || "").trim();
    return { name: v(0), business: v(1), email: q("email").value.trim(), service: v(2),
      message: [v(4), v(3) && `الباقة: ${v(3)}`, v(5) && `وسيلة التواصل المفضلة: ${v(5)}`].filter(Boolean).join("\n"),
      consent: q("consent").checked };
  };
  const text = d => `طلب مشروع جديد - EBX DIGITAL\nالاسم: ${d.name}\nالنشاط: ${d.business}\nالبريد: ${d.email}\nالخدمة: ${d.service}\n${d.message}`;
  const refresh = () => { const d = collect();
    if (EBX_WHATSAPP_NUMBER) { q("wa").style.display = ""; q("wa").href = `https://wa.me/${EBX_WHATSAPP_NUMBER}?text=${encodeURIComponent(text(d))}`; }
    q("mail").href = `mailto:${EBX_CONTACT_EMAIL}?subject=${encodeURIComponent("طلب مشروع جديد - EBX DIGITAL")}&body=${encodeURIComponent(text(d))}`; };
  document.addEventListener("input", refresh); refresh();
  q("send").addEventListener("click", async () => {
    const d = collect(), st = q("status");
    if (!d.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email) || !d.consent) { st.textContent = "من فضلك أكمل الاسم وبريدًا صحيحًا ووافق على التواصل."; return; }
    q("send").disabled = true; st.textContent = "جارٍ الإرسال…";
    try {
      const res = await fetch(`${EBX_SUPABASE_URL}/rest/v1/project_requests`, { method: "POST",
        headers: { apikey: EBX_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${EBX_SUPABASE_PUBLISHABLE_KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(d) });
      if (!res.ok) throw new Error(await res.text());
      st.textContent = "تم استلام طلبك وحفظه بنجاح. سنوافيك قريبًا.";
    } catch (e) { st.textContent = "تعذر الإرسال الآن. جرّب زر البريد أو واتساب."; console.error(e); }
    finally { q("send").disabled = false; }
  });
})();
