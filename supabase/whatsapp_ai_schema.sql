-- EBX DIGITAL WhatsApp AI assistant tables.
-- RLS on, no public policies: only Edge Functions (service role) read/write.
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  wa_message_id text,
  sender text not null check (char_length(sender) <= 32),
  sender_name text check (char_length(sender_name) <= 120),
  body text not null check (char_length(body) <= 4000),
  direction text not null check (direction in ('inbound', 'outbound_ai'))
);
alter table public.whatsapp_messages enable row level security;

create table if not exists public.ai_tasks (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null check (source in ('whatsapp', 'website', 'manual')),
  customer text check (char_length(customer) <= 200),
  contact text check (char_length(contact) <= 200),
  request text not null check (char_length(request) <= 4000),
  ai_reply text check (char_length(ai_reply) <= 4000),
  brief text check (char_length(brief) <= 6000),
  status text not null default 'new'
    check (status in ('new', 'reviewing', 'in_progress', 'waiting_customer', 'done', 'closed')),
  assignee text check (char_length(assignee) <= 120)
);
alter table public.ai_tasks enable row level security;

grant select, insert, update, delete on public.whatsapp_messages to service_role;
grant select, insert, update, delete on public.ai_tasks to service_role;
