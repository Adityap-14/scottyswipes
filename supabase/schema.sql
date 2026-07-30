-- ScottySwipes — Postgres schema for Supabase
-- ---------------------------------------------------------------------------
-- Idempotent: safe to re-run. Mirrors the repository modules in app.js
-- (Offers, Claims, MealLog, MealPlan, Favorites, Goals) plus a menus table
-- fed by scraper/scrape.py.
--
-- Apply via: Supabase SQL editor, `supabase db push`, or the Supabase MCP.
-- Run order matters (tables → RLS → view → RPC → triggers → seeds).
-- ===========================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ===========================================================================
-- profiles  — public-facing identity, 1:1 with auth.users
-- ===========================================================================
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  handle      text,                       -- e.g. "@johnd_ucr" (contact)
  display_name text,                       -- e.g. "John D."
  initials    text,                        -- e.g. "JD" (avatar fallback)
  created_at  timestamptz not null default now()
);

-- ===========================================================================
-- offers  — marketplace feed (Offers module / KEYS.offers)
--   user_id is NULLABLE so SQL-seeded demo rows can exist without an auth user.
--   `user_name` mirrors app.js offer.user ("user" is a reserved word).
-- ===========================================================================
create table if not exists public.offers (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete cascade,  -- null = demo seed
  kind        text not null default 'offer'
                check (kind in ('offer','request')),
  type        text not null
                check (type in ('meal_swipe','guest_swipe','dining_dollars')),
  venue       text,
  location    text,
  value       text,                        -- "Savor combo to-go"
  price       text,                        -- "$7 Cash"
  notes       text default '',
  payments    text[] not null default '{}',
  tags        text[] not null default '{}',
  contact     text,
  user_name   text,                        -- display name snapshot
  initials    text,
  order_items jsonb,                        -- structured menu picks (front-end `order`)
  pickup      text,                         -- pickup window label, e.g. "in 15 minutes"
  posted_at   timestamptz not null default now(),
  claimed     boolean not null default false,
  claimed_at  timestamptz,
  claimed_by  uuid references auth.users (id) on delete set null
);

create index if not exists offers_active_idx
  on public.offers (posted_at desc) where claimed = false;

-- ===========================================================================
-- claims  — post-claim meetup state (Claims module / KEYS.claims)
-- ===========================================================================
create table if not exists public.claims (
  id              uuid primary key default gen_random_uuid(),
  offer_id        uuid not null references public.offers (id) on delete cascade,
  offer_snapshot  jsonb not null,          -- frozen copy at claim time
  buyer_id        uuid references auth.users (id) on delete set null,
  seller_id       uuid references auth.users (id) on delete set null,
  status          text not null default 'pending'
                    check (status in ('pending','met','cancelled')),
  meetup_location text,
  meetup_time     text,
  message         text default '',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz,
  met_at          timestamptz,
  cancelled_at    timestamptz
);

create index if not exists claims_seller_idx on public.claims (seller_id);
create index if not exists claims_buyer_idx  on public.claims (buyer_id);

-- ===========================================================================
-- meal_logs  — what was actually eaten (MealLog module / KEYS.log)
-- ===========================================================================
create table if not exists public.meal_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  location_id   text,
  location_name text,
  meal          text default 'Snack',
  station       text default '',
  dietary       text[] not null default '{}',
  kcal          numeric,
  protein_g     numeric,
  carbs_g       numeric,
  fat_g         numeric,
  logged_at     timestamptz not null default now()
);

create index if not exists meal_logs_user_day_idx
  on public.meal_logs (user_id, logged_at desc);

-- ===========================================================================
-- meal_plans  — planned (not yet eaten) meals (MealPlan module / KEYS.plan)
-- ===========================================================================
create table if not exists public.meal_plans (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  location_id   text,
  location_name text,
  meal          text default '',
  station       text default '',
  dietary       text[] not null default '{}',
  kcal          numeric,
  protein_g     numeric,
  planned_at    timestamptz not null default now()
);

create index if not exists meal_plans_user_day_idx
  on public.meal_plans (user_id, planned_at desc);

-- ===========================================================================
-- favorites  — favorited dishes (Favorites module / KEYS.favorites)
--   fav_id is `${location_id}::${normalized_name}` (see favoriteId() in app.js)
-- ===========================================================================
create table if not exists public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  fav_id  text not null,
  added_at timestamptz not null default now(),
  primary key (user_id, fav_id)
);

-- ===========================================================================
-- goals  — nutrition + hydration targets (Goals module / KEYS.goals)
--   Defaults match DEFAULT_GOALS in app.js.
-- ===========================================================================
create table if not exists public.goals (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  kcal            integer not null default 2200,
  protein_g       integer not null default 140,
  carbs_g         integer not null default 260,
  fat_g           integer not null default 70,
  water_glasses   integer not null default 8,
  body_goal       text    not null default 'maintain'
                    check (body_goal in ('cut','maintain','bulk')),
  avoid_allergens text[]  not null default '{}',
  dietary_pref    text,   -- 'vegan'|'vegetarian'|'gluten_free'|'halal'|null
  customized      boolean not null default false,
  updated_at      timestamptz not null default now()
);

-- ===========================================================================
-- menus  — scraped FoodPro data (populated by scraper/scrape.py --supabase)
--   Single-row snapshot: payload is the full MENU_DATA object the scraper
--   already produces ({ generated_at, available_dates, locations: [...] }).
--   The front-end consumes it exactly like the old data/menus-data.js file.
-- ===========================================================================
create table if not exists public.menus (
  id          text primary key default 'current',
  payload     jsonb not null,
  scraped_at  timestamptz not null default now()
);

-- ===========================================================================
-- Row-Level Security
-- ===========================================================================
alter table public.profiles   enable row level security;
alter table public.offers     enable row level security;
alter table public.claims     enable row level security;
alter table public.meal_logs  enable row level security;
alter table public.meal_plans enable row level security;
alter table public.favorites  enable row level security;
alter table public.goals      enable row level security;
alter table public.menus      enable row level security;

-- profiles: anyone authenticated can read (display names in feed); self-write.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);
drop policy if exists profiles_upsert on public.profiles;
create policy profiles_upsert on public.profiles
  for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated using (id = auth.uid());

-- offers: shared read for all authenticated users; insert/delete only your own.
-- Claiming goes through claim_offer() (SECURITY DEFINER), so no UPDATE policy
-- is granted to clients — they cannot tamper with arbitrary offer columns.
drop policy if exists offers_select on public.offers;
create policy offers_select on public.offers
  for select to authenticated using (true);
drop policy if exists offers_insert on public.offers;
create policy offers_insert on public.offers
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists offers_delete on public.offers;
create policy offers_delete on public.offers
  for delete to authenticated using (user_id = auth.uid());

-- claims: only the buyer or seller can see/update their claim.
drop policy if exists claims_select on public.claims;
create policy claims_select on public.claims
  for select to authenticated
  using (auth.uid() = buyer_id or auth.uid() = seller_id);
drop policy if exists claims_update on public.claims;
create policy claims_update on public.claims
  for update to authenticated
  using (auth.uid() = buyer_id or auth.uid() = seller_id);

-- per-user tables: full CRUD scoped to the owner.
drop policy if exists meal_logs_own on public.meal_logs;
create policy meal_logs_own on public.meal_logs
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists meal_plans_own on public.meal_plans;
create policy meal_plans_own on public.meal_plans
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists favorites_own on public.favorites;
create policy favorites_own on public.favorites
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists goals_own on public.goals;
create policy goals_own on public.goals
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- menus: world-readable (incl. anon, for the public menu browser).
-- Writes happen only via the service-role key (scraper), which bypasses RLS.
drop policy if exists menus_select on public.menus;
create policy menus_select on public.menus
  for select to anon, authenticated using (true);

-- ===========================================================================
-- active_offers  — server-side enforcement of the 1-hour TTL (OFFER_TTL_MS)
-- ===========================================================================
create or replace view public.active_offers as
  select *
  from public.offers
  where claimed = false
    and posted_at > now() - interval '1 hour'
  order by posted_at desc;

-- Run the view with the querying user's privileges + RLS (not the creator's),
-- so it can't become an RLS bypass. (Postgres 15+/Supabase linter 0010.)
alter view public.active_offers set (security_invoker = true);

-- ===========================================================================
-- claim_offer(offer_id)  — atomic claim + meetup record
--   SECURITY DEFINER so it can flip offer claim columns without granting
--   clients a blanket UPDATE policy. Validates: caller is authenticated,
--   offer is still active, and buyer != seller.
-- ===========================================================================
create or replace function public.claim_offer(
  p_offer_id      uuid,
  p_meetup_time   text default null,
  p_message       text default ''
)
returns public.claims
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer  public.offers%rowtype;
  v_buyer  uuid := auth.uid();
  v_claim  public.claims%rowtype;
begin
  if v_buyer is null then
    raise exception 'not authenticated';
  end if;

  -- Lock the row to prevent a double-claim race.
  select * into v_offer from public.offers where id = p_offer_id for update;

  if not found then
    raise exception 'offer not found';
  end if;
  if v_offer.claimed then
    raise exception 'offer already claimed';
  end if;
  if v_offer.posted_at <= now() - interval '1 hour' then
    raise exception 'offer expired';
  end if;
  if v_offer.user_id is not null and v_offer.user_id = v_buyer then
    raise exception 'cannot claim your own offer';
  end if;

  update public.offers
     set claimed = true, claimed_at = now(), claimed_by = v_buyer
   where id = p_offer_id;

  insert into public.claims (
    offer_id, offer_snapshot, buyer_id, seller_id,
    meetup_location, meetup_time, message
  ) values (
    v_offer.id, to_jsonb(v_offer), v_buyer, v_offer.user_id,
    v_offer.location, p_meetup_time, p_message
  )
  returning * into v_claim;

  return v_claim;
end;
$$;

-- Only signed-in users may claim. Strip the implicit PUBLIC/anon grant.
revoke all on function public.claim_offer(uuid, text, text) from public, anon;
grant execute on function public.claim_offer(uuid, text, text) to authenticated;

-- ===========================================================================
-- Auth triggers
--   1. Gate signups to @ucr.edu (server-side; don't trust the client regex).
--   2. Auto-create a profile row on signup.
-- These run on auth.users, which requires owner/service privileges to create.
-- ===========================================================================
create or replace function public.enforce_ucr_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email !~* '@ucr\.edu$' then
    raise exception 'Only @ucr.edu email addresses are allowed';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_ucr_email on auth.users;
create trigger enforce_ucr_email
  before insert on auth.users
  for each row execute function public.enforce_ucr_email();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- These run only from triggers — they must never be REST-callable via the
-- exposed `public` schema (Supabase linter 0028/0029). Triggers still fire
-- regardless of these grants because they execute as the table owner.
revoke all on function public.enforce_ucr_email() from public, anon, authenticated;
revoke all on function public.handle_new_user()  from public, anon, authenticated;

-- ===========================================================================
-- Seed offers  — demo rows (user_id null) so the marketplace isn't empty.
--   posted_at is staggered within the last hour so countdown timers differ.
--   Re-running won't duplicate (guard on a sentinel value).
-- ===========================================================================
insert into public.offers
  (user_id, kind, type, venue, location, value, price, notes, payments, tags, contact, user_name, initials, posted_at)
select * from (values
  (null::uuid, 'offer',   'meal_swipe',     'savor',   'Savor',           'Savor combo to-go',         '$7 Cash',  'Heading there at 6pm anyway, can grab one extra.',            array['venmo','cash'],            array['To-go'],      '@johnd_ucr', 'John D.',   'JD', now() - interval '5 min'),
  (null::uuid, 'offer',   'guest_swipe',    'glasgow', 'Glasgow',         'Guest swipe into Glasgow',  '$8 Cash',  'Bringing my girlfriend in, can take one more.',               array['venmo'],                   array['Dinner 7pm'], '@sarahw',    'Sarah W.',  'SW', now() - interval '12 min'),
  (null::uuid, 'offer',   'dining_dollars', 'hub',     'HUB Plaza',       '$15 of HUB food',           '$8 Cash',  '',                                                            array['venmo','zelle','cashapp'], array['HUB'],        '@marcus_rr', 'Marcus R.', 'MR', now() - interval '19 min'),
  (null::uuid, 'offer',   'meal_swipe',     'noods',   'Noods',           'Noods bowl to-go',          '$8 Cash',  'Closing-time pickup, last call ~11:45pm.',                    array['venmo','cash'],            array['Late-night'], '@aishap',    'Aisha P.',  'AP', now() - interval '26 min'),
  (null::uuid, 'request', 'dining_dollars', 'scottys', 'Scotty''s Market', '$20 from Scotty''s',       '$10 Cash', 'Need protein bars + drinks for SRC. Will Venmo right after.',  array['venmo','cashapp'],         array['Asking'],     '@tyrellk',   'Tyrell K.', 'TK', now() - interval '33 min'),
  (null::uuid, 'request', 'guest_swipe',    'lothian', 'Lothian',         'Guest swipe to Lothian',    '$7 Cash',  'Just need someone to walk me in around 7pm.',                 array['venmo','cash'],            array['Tonight'],    '@priyas',    'Priya S.',  'PS', now() - interval '40 min')
) as seed
where not exists (
  select 1 from public.offers where user_id is null and contact = '@johnd_ucr'
);
