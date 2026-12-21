-- Skema database Dashboard Raport.
-- Jalankan SEKALI di Supabase → SQL Editor → New query → paste → Run.

create table if not exists templates (
  id text primary key,
  name text not null,
  width int not null default 1080,
  height int not null default 1920,
  slides jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists periods (
  id text primary key,
  name text not null,
  kind text not null default 'Q1',
  year text not null default '',
  is_active boolean not null default false,
  config jsonb not null default '{}',
  pengantar text not null default '',
  ketua_nama text not null default '',
  ketua_jabatan text not null default '',
  ketua_photo text,
  email_subject text not null default '',
  email_body text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists departments (
  id text primary key,
  name text not null,
  label text not null default '',
  template_id text references templates(id) on delete set null,
  attributes jsonb not null default '[]',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists staff (
  id text primary key,
  name text not null,
  email text not null default '',
  photo text,
  department_id text not null references departments(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists scores (
  id text primary key,
  period_id text not null references periods(id) on delete cascade,
  staff_id text not null references staff(id) on delete cascade,
  department_id text not null,
  nilai jsonb not null default '{}',
  kesan jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (period_id, staff_id)
);

create table if not exists email_logs (
  id text primary key,
  period_id text not null references periods(id) on delete cascade,
  staff_id text not null references staff(id) on delete cascade,
  department_id text not null,
  recipient text not null,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists scores_period_idx on scores(period_id);
create index if not exists staff_dept_idx on staff(department_id);
create index if not exists logs_period_idx on email_logs(period_id);

-- Kunci semua tabel: hanya server (service role key) yang boleh membaca/menulis.
alter table templates enable row level security;
alter table periods enable row level security;
alter table departments enable row level security;
alter table staff enable row level security;
alter table scores enable row level security;
alter table email_logs enable row level security;

-- Bucket penyimpanan foto & background (privat).
insert into storage.buckets (id, name, public)
values ('raport', 'raport', false)
on conflict (id) do nothing;
