# ScottySwipes — Action Plan

> Concrete tasks based on the strategic decisions made. For competitive
> analysis, tier rationale, and the bigger-picture discussion, see `TODO.md`.

---

## 🎯 Strategic posture (decided, do not re-litigate)

- ✅ **Free for users forever** — never charge students for anything
- ✅ **Local ads = revenue model** — boba shops, apartments, restaurants near UCR
- ✅ **PWA as primary surface** — installable from browser, no App Store
- ✅ **SMS middleman via Twilio** — for transaction coordination only, not the whole app
- ✅ **Website ads first** (year 1), SMS ads as premium tier later
- ❓ **Marketplace shape** — cash-trade vs donor/receiver vs hybrid — **pending user research with 5 friends**

---

## 🧠 Phase 0: Validation (do this FIRST, no code)

Each of these takes < 30 minutes and unblocks 10+ hours of building.

- [ ] **Text 5 UCR friends this exact message:** *"Hypothetical app where you can post 'I have $20 dining $, will sell for $10 cash' AT meeting spot OR 'I need a meal today, anyone willing to guest-swipe me in?' Which would you actually use — the trade one, the donor one, or both? And would you be cool giving your phone number to sign up?"*
- [ ] **Show 3 of those friends the current `localhost:8765/menus.html`** — record their first 60 seconds reactions. What do they touch first? What confuses them?
- [ ] **Pick a name** — "Scotty" leans on UCR mascot which is a shutdown risk. Names to consider: Spare, Plateful, Handoff, Crumb. **Don't deploy under "ScottySwipes" — change before any public URL.**
- [ ] **Email Marcus Van Vleet** (UCR Exec Director of Dining) introducing yourself + the data-feedback angle. Even one paragraph. Plant the seed.

---

## 🐛 Phase 1: Bugs + cleanup (1-2 evenings)

You mentioned "lots of errors" — list them specifically here so they can be tackled. Some I noticed:

- [x] **Floating-point macros** — rounding pass verified everywhere macros render (nutrition panel, compare modal, tracker) *(done 2026-07-08)*
- [x] **The dead `renderVenueStrip` function** — already removed
- [x] **Stale `venue-strip` CSS** — already removed
- [x] **Tracker → Goals modal:** body-goal sync fixed (openGoalsModal resets the pending preset)
- [x] **Marketplace** stale seed offers — obsolete since the Supabase migration (offers come from `active_offers` view)
- [ ] *(Add the specific bugs you've spotted as you find them)*

---

## 🏗 Phase 2: Backend foundation (1-2 weeks, biggest single chunk)

**Supabase** is the right answer. Free tier covers ~50k MAU.

- [ ] Create Supabase project at supabase.com — copy URL + anon key
- [ ] **Schema design + migrations:**
  - [ ] `users` (id, email, phone, phone_verified, display_name, initials, body_goal, dietary_pref, avoid_allergens, water_glasses, kcal_goal, etc., created_at)
  - [ ] `offers` (id, user_id, kind, type, venue, value, price, notes, payments, pickup, posted_at, expires_at, claimed_by, claimed_at, status)
  - [ ] `claims` (id, offer_id, buyer_id, seller_id, meetup_location, meetup_time, status, sms_thread_id, created_at, completed_at)
  - [ ] `meal_logs` (id, user_id, name, location_id, station, meal, kcal, protein_g, carbs_g, fat_g, dietary, logged_at, qty)
  - [ ] `meal_plans` (same as logs + planned_for)
  - [ ] `favorites` (user_id, location_id, item_name, created_at) — PK is (user_id, location_id, item_name)
  - [ ] `reports` (id, reporter_id, target_type, target_id, reason, resolved, created_at)
  - [ ] `item_corrections` (item_name, location_id, field, original_value, suggested_value, flag_count) — the data-quality crowd-correction table
- [ ] **Row-level security policies** — users see only their own data; offers/claims have specific rules
- [ ] **Replace `localStorage` calls** in `app.js`:
  - [ ] `Session.signIn(email)` → Supabase magic link (`supabase.auth.signInWithOtp`)
  - [ ] `Offers.add()` → `supabase.from('offers').insert()`
  - [ ] `Offers.active()` → `supabase.from('offers').select().eq('status', 'active')`
  - [ ] `Claims.create()` → `supabase.from('claims').insert()` + trigger SMS thread
  - [ ] `MealLog.add()` → `supabase.from('meal_logs').insert()`
  - [ ] `Favorites.toggle()` → upsert/delete
  - [ ] `Goals.get/set()` → `users` table column upsert
- [ ] **Restrict signup to @ucr.edu emails** — magic link filter on `supabase.auth` policy
- [ ] **Realtime subscriptions** for marketplace feed (`supabase.channel('offers').on('postgres_changes', ...)`) so new offers appear without refresh
- [ ] Migrate any test data you want kept

---

## 📱 Phase 3: PWA conversion (1-2 days)

Makes the web app installable from any browser → home-screen icon → looks/feels native.

- [x] **Add `manifest.json`** to project root: *(done 2026-07-08)*
  ```json
  {
    "name": "ScottySwipes",
    "short_name": "Swipes",
    "start_url": "/marketplace.html",
    "display": "standalone",
    "theme_color": "#002975",
    "background_color": "#F6F6F6",
    "icons": [{ "src": "icon-192.png", "sizes": "192x192", "type": "image/png" }, ...]
  }
  ```
- [x] **Create app icons** (192, 512, maskable) — generated via `scraper/make_icons.py`
- [x] **Link manifest** in every HTML file's `<head>`
- [ ] **Service worker** (`sw.js`) — caches menu data + assets for offline browsing:
  - [ ] Cache HTML, CSS, JS on install
  - [ ] Cache `data/menus.json` with stale-while-revalidate
  - [ ] Background sync for offers when reconnected
- [x] **Register service worker** on every page (`sw.js`: network-first pages, SWR assets, Supabase never intercepted)
- [ ] **Add install prompt** logic — show "Install app" button when `beforeinstallprompt` fires
- [x] **iOS standalone meta tags** on every page
- [ ] **Test installation flow** on both iOS Safari and Android Chrome real devices

---

## 📨 Phase 4: SMS middleman via Twilio (3-5 days)

The trust + safety + ad-inventory unlock.

- [ ] **Sign up for Twilio**, get $15 trial credit
- [ ] **Buy one US local phone number** ($1.15/mo)
- [ ] **Register brand + campaign with 10DLC** — required for US A2P SMS in 2026, otherwise messages get filtered. $50 + $10/mo.
- [ ] **Phone verification flow at signup:**
  - [ ] User enters phone → server sends 6-digit code → user enters it back → store `phone_verified=true`
  - [ ] **Explicit opt-in checkbox**: "I consent to receive transaction confirmations and occasional partner offers from ScottySwipes. Reply STOP to opt out anytime." (this is what makes future SMS ads TCPA-compliant)
- [ ] **Twilio webhook endpoint** (Supabase Edge Function or Vercel serverless)
  - [ ] Receives inbound SMS
  - [ ] Looks up active claim by sender phone + thread ID
  - [ ] Forwards to counterparty via Twilio API
- [ ] **Claim → SMS flow:**
  - [ ] Buyer claims offer
  - [ ] Backend creates claim record + SMS thread ID
  - [ ] Buyer + seller both get text: "Connected! Reply to this thread to coordinate meetup with [Name]. Reply DONE when complete or STOP to cancel."
- [ ] **Spam/scam keyword scanning** — flag messages containing "send Venmo first," "wire transfer," etc.
- [ ] **Thread auto-expiry** after 24h or `DONE` keyword
- [ ] **STOP handling** — global opt-out, write to `users.sms_opt_out` field

---

## 💰 Phase 5: Ad infrastructure (3-4 days)

Stub the slots now so they're ready when you sell.

- [ ] **Database table** `ad_campaigns` (id, advertiser_name, slot, image_url, link_url, copy_text, starts_at, ends_at, impressions, clicks)
- [ ] **Ad slot components** in HTML — add hidden `<div>` slots with consistent IDs:
  - [ ] `#ad-slot-marketplace-top` in `marketplace.html`
  - [ ] `#ad-slot-menus-sidebar` in `menus.html`
  - [ ] `#ad-slot-meetup-confirm` in `meetup.html` and confirmation SMS template
- [ ] **Admin panel** at `/admin.html` (auth-gated, your-user-id only)
  - [ ] List of active campaigns
  - [ ] Form to add new campaign (advertiser, slot, image upload, link, dates)
  - [ ] Stats per campaign
- [ ] **Ad-serving logic** — random selection by slot, weighted by `paid_priority`
- [ ] **Click tracking** — redirect through `/click?id=...` that logs then 302's
- [ ] **Build apartment listings page** `apartments.html` — dedicated grid of property cards, each one paid
- [ ] **Public pricing/media-kit page** `advertise.html` — one-pager showing audience stats, ad slots, prices, contact form
- [ ] **Stripe integration** (later) — invoice generation for ad sales

---

## 🚀 Phase 6: Pre-launch polish (1-2 days)

Make the first-visit experience not embarrassing.

- [x] **Landing page** at `/index.html` — hero, features, how-it-works, non-affiliation footer *(done 2026-07-08; also fixed the stale `ss.session` redirect bug)*
  - [ ] 1-screen hero: "Find food, share swipes, track your day. Free for UCR students."
  - [ ] 3-screenshot/GIF carousel showing menus, marketplace, tracker
  - [ ] Single "Get started" → login flow
  - [ ] Footer with "Not affiliated with UCR" + R'Pantry/Inland Harvest links
- [ ] **Welcome onboarding** after first sign-in — 3-card swipeable intro
- [ ] **Demo seed button** in profile (for demos: load sample favorites/logs so the app isn't empty)
- [x] **FAQ page** — `faq.html`, 10 questions incl. official-status/risk/payments *(done 2026-07-08)*
- [ ] **About page** — your story (briefly), what it is, how it works, contact email
- [ ] **Empty states** with illustrations on every page (currently mostly text)
- [x] **Skeleton loading states** — shimmer skeleton on menus *(done 2026-07-08)*

---

## 📣 Phase 7: Soft launch (1 week)

Don't go viral, go slow.

- [ ] **Deploy to Vercel** (free, takes 5 min)
  - [ ] Custom domain (something cheap on Namecheap, ~$12/yr)
  - [ ] HTTPS auto-provisioned
- [ ] **Set up Plausible Analytics** ($9/mo, privacy-respecting) — track real usage
- [ ] **Set up Sentry** (free tier) — catch errors users hit
- [ ] **Text 10 friends the link** — observe what they do, take notes
- [ ] **Fix the top 5 things they complain about** within 48 hours
- [ ] **Post in r/UCR** with a softly-worded intro after that
- [ ] **Print 50 QR-code flyers**, leave at the HUB
- [ ] **Track weekly active users** weekly — chart it

---

## 💼 Phase 8: Ad sales (ongoing once you have 500+ weekly actives)

This is sales work. There's no shortcut.

- [ ] **Build an advertiser kit** (PDF or Notion page):
  - [ ] Audience size + demographics
  - [ ] Engagement stats
  - [ ] Ad slot mockups with prices
  - [ ] Case study (after the first paying advertiser)
- [ ] **Draft cold-email template** for local businesses
- [ ] **List 30 nearby businesses** to email:
  - [ ] Boba shops: Boba Time, Kung Fu Tea, Sharetea, Tastea, Tea Story
  - [ ] Restaurants: Tio's Tacos, Heroes, Pieology, Slice of Italy, etc.
  - [ ] Apartment complexes: University Village, Stonegate, The Pointe, Camden, etc.
  - [ ] Services: tutoring, ride-share, hair salons
- [ ] **Cold-email 5/week** with personalized hooks
- [ ] **Target: 3 paying advertisers by end of month 2 after launch** (~$600/mo)
- [ ] **Target: 8 paying advertisers by end of month 6** (~$1,500/mo)

---

## 🛡 Phase 9: Tier 0.5 data-quality + UCR partnership (in parallel with growth)

- [ ] **"Report wrong" button** on each menu item (already detailed in TODO.md Tier 0.5)
- [ ] **AI sanity check** of FoodPro kcal — script that runs after scrape, flags implausible values, suggests USDA-grounded estimates
- [ ] **Cross-reference with USDA FoodData Central** — free API
- [ ] **Weekly digest** of flagged items
- [ ] **Email Gustavo Plasencia** with first digest after 4 weeks of data — partnership pitch foundation

---

## 🔬 Phase 10: Iteration (months 3+)

These are the "earn the right to build" features — only worth doing if user metrics justify.

- [ ] Health score v2 (after seeing what users actually need)
- [ ] In-app chat (only if SMS isn't enough)
- [ ] Multi-campus codebase prep (Phase 2 for other UCs)
- [ ] Sponsored confirmation SMS (premium ad product)
- [ ] Friend system / hangouts board (Nom-style)
- [ ] Push notifications via service worker

---

## 📊 Success metrics to track

| Metric | Week 1 target | Month 1 target | Month 3 target |
|---|---|---|---|
| Weekly active users | 20 | 100 | 500 |
| Posts per week | 5 | 30 | 150 |
| Successful meetups | 1 | 15 | 80 |
| Paying advertisers | 0 | 1 | 3 |
| Monthly revenue | $0 | $200 | $800 |

If you're hitting weekly targets, double down. If you're not, ask another 5 friends what they actually want before building more.

---

## 🛑 Things explicitly NOT to do (anti-TODO)

- ❌ Don't take a cut of swipe trades. Ever. UBerk Eats died for this.
- ❌ Don't deploy under "ScottySwipes" name. Rename first.
- ❌ Don't build features for hypothetical users — build for the 5 friends you texted.
- ❌ Don't add SMS ads before TCPA-compliant opt-in is wired in at signup.
- ❌ Don't pitch UCR Dining a partnership until you have ≥4 weeks of "Report wrong" data to show.
- ❌ Don't optimize anything until you have ≥100 weekly actives. Premature optimization is procrastination.
