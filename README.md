# EBX DIGITAL

منتج حقيقي مجاني: واجهة GitHub Pages + Supabase Postgres + Supabase Edge Function للذكاء الاصطناعي.

## البيانات
- `project_requests`: طلبات المشاريع الحقيقية بموافقة صريحة.
- `tool_results`: مدخلات/مخرجات الأدوات بموافقة صريحة.
- RLS: إدخال عام بموافقة فقط، لا قراءة/تعديل/حذف عام.

## الربط
1. أنشئ مشروع Supabase مجاني وشغّل `supabase/schema.sql`.
2. انشر Edge Function `ebx-ai` وضع `AI_API_KEY` كسر في Supabase فقط.
3. ضع Supabase URL وanon key العام في إعدادات الواجهة (anon key ليس سرًا، الحماية RLS).
4. فعّل GitHub Pages من فرع main.

لا مفاتيح سرية في الواجهة أو GitHub. لا دفع.
