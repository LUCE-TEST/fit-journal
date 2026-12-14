-- ============================================================================
-- 轻步健身 · FitJournal — Supabase PostgreSQL 数据库建表与 RLS 安全策略
-- 请在 Supabase 控制台 -> SQL Editor 中整段粘贴运行
-- ============================================================================

create extension if not exists "pgcrypto";

-- 自动更新 updated_at 字段触发器函数
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. 用户资料表
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  current_weight_kg numeric(5, 2) not null default 65.0,
  target_weight_kg numeric(5, 2) not null default 60.0,
  active_formula_id uuid,
  daily_stair_goal_min integer not null default 30,
  planned_food_ids jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- 如已建表过，可执行此语句补充列：
alter table public.profiles add column if not exists planned_food_ids jsonb not null default '[]'::jsonb;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- 2. 饮食营养素计算公式表
create table if not exists public.diet_formulas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  mode text not null check (mode in ('multiplier', 'expression')) default 'multiplier',
  carbs_expr text not null,
  protein_expr text not null,
  fat_expr text not null,
  is_preset boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_diet_formulas_user_id on public.diet_formulas (user_id);
alter table public.diet_formulas enable row level security;

create policy "diet_formulas_select_own" on public.diet_formulas
  for select using (auth.uid() = user_id);
create policy "diet_formulas_insert_own" on public.diet_formulas
  for insert with check (auth.uid() = user_id);
create policy "diet_formulas_update_own" on public.diet_formulas
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "diet_formulas_delete_own" on public.diet_formulas
  for delete using (auth.uid() = user_id);

-- 3. 食物热量与营养素库
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  brand text not null default '',
  category text not null check (category in ('staple', 'meat_egg', 'vegetable')) default 'staple',
  basis_type text not null check (basis_type in ('per_100g', 'per_100ml', 'per_serving')) default 'per_100g',
  serving_size_g numeric(7, 2),
  calories_kcal numeric(8, 2) not null default 0,
  carbs_g numeric(7, 2) not null default 0,
  protein_g numeric(7, 2) not null default 0,
  fat_g numeric(7, 2) not null default 0,
  source text not null check (source in ('ocr', 'manual')) default 'manual',
  raw_ocr_text text,
  created_at timestamptz not null default now()
);

alter table public.foods add column if not exists category text not null default 'staple';

create index if not exists idx_foods_user_id on public.foods (user_id);
alter table public.foods enable row level security;

create policy "foods_select_own" on public.foods
  for select using (auth.uid() = user_id);
create policy "foods_insert_own" on public.foods
  for insert with check (auth.uid() = user_id);
create policy "foods_update_own" on public.foods
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "foods_delete_own" on public.foods
  for delete using (auth.uid() = user_id);

-- 4. 每日饮食打卡记录
create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id uuid references public.foods (id) on delete set null,
  food_name_snapshot text not null,
  amount_g numeric(8, 2) not null default 100,
  servings numeric(7, 2),
  calories_kcal numeric(8, 2) not null default 0,
  carbs_g numeric(7, 2) not null default 0,
  protein_g numeric(7, 2) not null default 0,
  fat_g numeric(7, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_meal_logs_user_date on public.meal_logs (user_id, log_date);
alter table public.meal_logs enable row level security;

create policy "meal_logs_select_own" on public.meal_logs
  for select using (auth.uid() = user_id);
create policy "meal_logs_insert_own" on public.meal_logs
  for insert with check (auth.uid() = user_id);
create policy "meal_logs_update_own" on public.meal_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "meal_logs_delete_own" on public.meal_logs
  for delete using (auth.uid() = user_id);

-- 5. 健身锻炼记录（默认爬楼梯）
create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  exercise_type text not null default 'stair_climbing',
  duration_seconds integer not null check (duration_seconds > 0),
  started_at timestamptz,
  ended_at timestamptz,
  estimated_kcal numeric(8, 2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_workout_logs_user_date on public.workout_logs (user_id, log_date);
alter table public.workout_logs enable row level security;

create policy "workout_logs_select_own" on public.workout_logs
  for select using (auth.uid() = user_id);
create policy "workout_logs_insert_own" on public.workout_logs
  for insert with check (auth.uid() = user_id);
create policy "workout_logs_update_own" on public.workout_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "workout_logs_delete_own" on public.workout_logs
  for delete using (auth.uid() = user_id);

-- 6. 每日体重记录
create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5, 2) not null check (weight_kg > 20 and weight_kg < 350),
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists idx_weight_logs_user_date on public.weight_logs (user_id, log_date);
alter table public.weight_logs enable row level security;

create policy "weight_logs_select_own" on public.weight_logs
  for select using (auth.uid() = user_id);
create policy "weight_logs_insert_own" on public.weight_logs
  for insert with check (auth.uid() = user_id);
create policy "weight_logs_update_own" on public.weight_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "weight_logs_delete_own" on public.weight_logs
  for delete using (auth.uid() = user_id);

-- 开启 Supabase Realtime 多端实时同步
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.diet_formulas;
alter publication supabase_realtime add table public.foods;
alter publication supabase_realtime add table public.meal_logs;
alter publication supabase_realtime add table public.workout_logs;
alter publication supabase_realtime add table public.weight_logs;
