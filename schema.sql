-- Life OS 27 · tablas. Pega todo en Supabase → SQL Editor → Run.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists users (
  id text primary key,
  state jsonb,
  whoop jsonb,
  whoop_tokens jsonb,
  updated_at timestamptz default now()
);
create table if not exists push_subs (
  endpoint text primary key,
  user_id text not null,
  sub jsonb not null,
  created_at timestamptz default now()
);
create table if not exists notif_log (
  user_id text not null,
  key text not null,
  sent_at timestamptz default now(),
  primary key (user_id, key)
);
create table if not exists app_opens (
  id bigserial primary key,
  user_id text not null,
  app text,
  local_date text not null,
  at timestamptz default now()
);
create index if not exists app_opens_day on app_opens (user_id, local_date);

-- Nadie puede leer estas tablas desde fuera: solo el servidor (clave service_role).
alter table users enable row level security;
alter table push_subs enable row level security;
alter table notif_log enable row level security;
alter table app_opens enable row level security;
