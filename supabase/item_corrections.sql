-- ScottySwipes — "Report wrong" data-quality migration
-- ---------------------------------------------------------------------------
-- Adds crowd-sourced correction of FoodPro nutrition/label data. Each row is
-- ONE user's flag on ONE (location, item, field). Consensus (how many distinct
-- students agree, and the modal suggested value) is computed via a
-- SECURITY DEFINER function so the raw per-user rows stay private (a user can
-- only read their own flags) while aggregate counts are world-visible to
-- authenticated users — mirroring the claim_offer() pattern in schema.sql.
--
-- Idempotent: safe to re-run. Apply via Supabase SQL editor, `supabase db push`,
-- or the Supabase MCP (apply_migration / execute_sql).
--
-- STATUS: applied to project mjxbyiiztgtlipxhcouv on 2026-08-09 (migration
-- name `item_corrections`). Verified end-to-end through PostgREST with a real
-- student JWT: upsert-not-duplicate, own-rows-only reads, anon denied on both
-- RPCs, and a spoofed user_id rejected by the RLS WITH CHECK.
-- ===========================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ===========================================================================
-- item_corrections — one flag per (user, location, item, field)
--   field: which datum is wrong. `original_value` is what FoodPro/the app shows
--   at flag time; `suggested_value` is the student's proposed fix (optional for
--   an "it's just wrong" flag). The unique key lets a student refine their own
--   flag via upsert instead of spamming duplicates.
-- ===========================================================================
create table if not exists public.item_corrections (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  location_id     text not null,
  item_name       text not null,
  field           text not null default 'other'
                    check (field in ('kcal','protein_g','carbs_g','fat_g',
                                     'sodium_mg','fiber_g','sugars_g',
                                     'saturated_fat_g','name','dietary',
                                     'allergens','serving','other')),
  original_value  text,
  suggested_value text,
  note            text default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, location_id, item_name, field)
);

create index if not exists item_corrections_item_idx
  on public.item_corrections (location_id, item_name);

-- ===========================================================================
-- Row-Level Security — a user only ever sees/edits their OWN flags. Aggregate
-- consensus is exposed through item_correction_stats() below, never by reading
-- other users' rows directly.
-- ===========================================================================
alter table public.item_corrections enable row level security;

drop policy if exists item_corrections_own on public.item_corrections;
create policy item_corrections_own on public.item_corrections
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ===========================================================================
-- item_correction_stats(location_id, item_name)
--   Aggregate consensus for one item: for each flagged field, how many DISTINCT
--   students flagged it, the modal (most-common) suggested value, and the most
--   recent original value seen. SECURITY DEFINER so it can count across all
--   users without granting blanket select on the base table.
-- ===========================================================================
create or replace function public.item_correction_stats(
  p_location_id text,
  p_item_name   text
)
returns table (
  field            text,
  flag_count       bigint,
  suggested_value  text,
  original_value   text
)
language sql
security definer
set search_path = public
as $$
  select
    c.field,
    count(distinct c.user_id)                                   as flag_count,
    mode() within group (order by c.suggested_value)
      filter (where coalesce(c.suggested_value, '') <> '')      as suggested_value,
    (array_agg(c.original_value order by c.created_at desc))[1] as original_value
  from public.item_corrections c
  where c.location_id = p_location_id
    and c.item_name   = p_item_name
  group by c.field
  order by flag_count desc;
$$;

-- Only signed-in users may read consensus. Strip the implicit PUBLIC/anon grant.
revoke all on function public.item_correction_stats(text, text) from public, anon;
grant execute on function public.item_correction_stats(text, text) to authenticated;

-- ===========================================================================
-- item_correction_summary(location_ids[])
--   One round-trip for a whole page of menus: for every flagged item at the
--   given halls, how many DISTINCT students flagged it and which field is most
--   contested. Drives the "N flagged" badge on menu rows without firing one
--   RPC per item. Also SECURITY DEFINER for the same reason as above.
-- ===========================================================================
create or replace function public.item_correction_summary(
  p_location_ids text[]
)
returns table (
  location_id text,
  item_name   text,
  flag_count  bigint,
  top_field   text
)
language sql
security definer
set search_path = public
as $$
  select
    c.location_id,
    c.item_name,
    count(distinct c.user_id)                as flag_count,
    mode() within group (order by c.field)   as top_field
  from public.item_corrections c
  where c.location_id = any(p_location_ids)
  group by c.location_id, c.item_name;
$$;

revoke all on function public.item_correction_summary(text[]) from public, anon;
grant execute on function public.item_correction_summary(text[]) to authenticated;
