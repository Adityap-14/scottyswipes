# ScottySwipes

Lightweight web platform for UC Riverside students: peer-to-peer dining swipe
marketplace, unified menu browser, and calorie tracker. Built for the hackathon.
Backed by Supabase (Postgres + RLS + real email-OTP auth) — see
`supabase/schema.sql` for the full schema, policies, and the `claim_offer` RPC.

## Quick start

```bash
# 1. Refresh menu data from foodpro.ucr.edu (takes ~3s)
pip install -r scraper/requirements.txt
python scraper/scrape.py
# add --supabase (needs SUPABASE_SERVICE_ROLE_KEY, see scraper/.env.example)
# to also push the snapshot to the cloud `menus` table

# 2. Serve the static site (any static server works)
python -m http.server 8000
# → http://localhost:8000
```

Menus load from the Supabase `menus` table first and fall back to the bundled
`data/menus-data.js` snapshot, so the menu browser works even with no cloud
data pushed yet. Everything else (auth, offers, claims, meal log, favorites,
goals) is live Supabase data and needs a signed-in `@ucr.edu` user.

## Pages

| Page | What it does |
|---|---|
| `index.html` | Redirects to login |
| `login.html` | `@ucr.edu` email + 6-digit OTP (real Supabase auth). Verify → marketplace. |
| `marketplace.html` | Live "Meal Match" feed with countdown timers and claim buttons |
| `post-offer.html` | Create a new swipes/dining-dollars/guest-pass offer |
| `meetup.html` | Post-claim coordination page (status, location, mark met/cancel) |
| `menus.html` | Unified menu browser powered by scraped FoodPro data |
| `tracker.html` | Daily calorie ring, protein target, hydration, meal log |
| `profile.html` | Identity card, per-user stats, active meetup shortcut, sign out |

## Data pipeline

```
foodpro.ucr.edu (HTML)
        │
        ▼
  scraper/scrape.py  ──►  data/menus.json
        │                 data/menus-data.js (window.MENU_DATA)
        ▼
   menus.html (static site)
```

Glasgow, Lothian, Noods, The Stable, Savor, and **The Barn** all have live
FoodPro menus (`locationNum` in `scraper/locations.py`) and are scraped with
real dietary/allergen tags; run with `--macros` to pull each item's calories
and macros from its FoodPro nutrition label. A location returns empty when it's
closed for the day.

HUB Plaza franchises (Panda, Habit, Chronic Tacos, Halal Shack, Hibachi-San,
Subway, etc.) have no FoodPro feed, so their items are curated in
`scraper/static_menus.py`. National-chain nutrition is cross-checked against
each chain's official published data; concept vendors are estimates. The UI
surfaces all curated items as "approximate."

See `scraper/README.md` for the parser internals and JSON schema.

## Backend

All pages run on `app.supabase.js` (same `window.ScottySwipes.*` API as the
old localStorage `app.js`, but async + RLS-backed). The legacy `app.js` is
kept only as a reference for the pure helpers it shares.

- Auth: Supabase email OTP, restricted to `@ucr.edu` by a DB trigger
- Claims: atomic `claim_offer` RPC (marks offer + inserts claim in one tx)
- Realtime: `Claims.onClaimToMyOffer()` pushes claims on your offers live

## Not built (out of scope)

- Push notifications for offer claims (realtime channel exists, no UI yet)
- In-app messaging between buyer/seller (coordination is via the contact field)
