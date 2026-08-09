# ScottySwipes — TODO

A prioritized list informed by reviewing every comparable student-built college
dining app, what they did, and what got them shut down. Brutal-honest about
risk vs effort.

---

## 🚨 Competitive landscape (what I found)

| App | School | What happened | Lesson |
|---|---|---|---|
| **UBerk Eats** | UC Berkeley | Launched Nov 2025 — same exact concept as ScottySwipes (sell unused swipes). **Shut down within weeks** by Berkeley Dining; meal swipes ruled non-transferable. | The straight-commerce marketplace is doomed. UCR will follow Berkeley's playbook. |
| **SwipeShare** | UNC | Peer swipe marketplace. **Shut down** by UNC Dining. | Same reason. Independent confirmation. |
| **BruinDining** | UCLA | Menu-only app (no marketplace), 20k daily users. **Shut down** by UCLA branding team for using "Bruin" name + UCLA visual assets. | Even a benign feature can get killed for trademark/branding. |
| **Columbia Swipes** | Columbia | Same domain but reframed as **donor↔receiver charity**. ✅ **Still alive.** | Charity framing survives where commerce dies. |
| **Nom Dining** | UCI/UCSD/UCLA | 3rd party (not student), 4.5★ / 295 reviews. Multi-feature: menus + events + gym capacity + roommate finder. | Diversified feature set so a single-feature shutdown isn't fatal. |
| **Swipe (UConn)** | UConn | Solo founder, **nutrition focus** — health scores 0-99, allergen flagging, meal builder, macro tracking. No commerce. ✅ **Still alive, growing.** | Pure nutrition tools don't trigger shutdowns. |
| **Swipe Out Hunger** | 80+ schools | Nonprofit donor model — university partnerships. | Sanctioned > unsanctioned. |

**The two big takeaways:**

1. **The current ScottySwipes marketplace will be killed by UCR Dining the moment they notice it.** Berkeley's case (Nov 2025) is the exact precedent — same product, same university system, same outcome.
2. **The "Scotty" name + UCR-themed branding accelerates that shutdown** (see BruinDining). It signals to UCR that it's UCR-affiliated when it isn't.

---

## 🛑 Tier 0: Existential decisions — must answer before any more building

> If you skip this tier, every feature you ship after has a ~50% chance of being deleted in 90 days.

- [ ] **Decide the marketplace's fate.** Options:
  - **(A) Pivot to donation model.** Buyers become "receivers," sellers become "donors." No cash transactions. Same matching, totally different legal posture. ← Columbia survives doing this.
  - **(B) Restrict to guest-swipe + to-go pickup framing (no $).** "I'll grab you a Savor combo" as a favor exchange, with Venmo as "Thanks." Gray but plausibly defensible.
  - **(C) Get UCR Dining to bless it before launch.** Email them. Pitch as a swipe-utilization tool that benefits them.
  - **(D) Ship anyway and accept it dies.** Don't do this — students who use it could face contract violations.
- [ ] **Rename.** "ScottySwipes" leans on UCR's trademarked mascot. Pick a name that doesn't read as UCR-official:
  - "HighSwipe" / "MealMatch" / "Pass the Plate" / "CampusBites" — none use UCR IP
- [ ] **Remove UCR visual claims** from the brand. The R'logo, gold/blue palette, "Highlander" copy — all flag the app as UCR-official to their lawyers.
- [x] **Write the ToS + Privacy Policy** — `terms.html` + `privacy.html` drafted (plain-English, not lawyer-reviewed) *(2026-07-08)*
- [ ] **Add an acknowledgment checkbox** at signup: "I understand transferring meal plan benefits may violate my UCR Housing & Dining Contract."

---

## 🤝 Tier 0.5: Data quality + UCR Dining partnership angle

> Connecting two facts: **UCR Dining is self-operated** (not contracted to
> Sodexo/Aramark), and **FoodPro entries are typed by named UCR culinary
> managers**. That means every bad data point in FoodPro has a human at UCR
> who would actually fix it if asked. This tier turns "we scrape your bad
> data" into "we report your bad data so you can fix it" — which flips us
> from competitor to partner and inoculates against the Berkeley/UNC shutdown
> trajectory.

### Build the evidence
- [x] **"Report wrong" button** on each menu item — captures location + item + which *field* is wrong + the student's suggested value + a note. Persisted to Supabase (`item_corrections`), not localStorage: reachable from the macros dropdown on every row (including items with no nutrition data) and from the red "Bad data" badge, which opens the form pre-filled to Calories. Re-reporting the same field upserts instead of duplicating, and a student can withdraw their own flag. *(done 2026-08-09)*
- [x] **Crowdsourced correction overlay** — a row chip shows `N flagged` (blue "You flagged" when it's yours), the macros dropdown says "*N students say this is wrong*", and the report form lists per-field consensus: `Calories — most say it should be 320 · 3 reports`. Raw flags stay private to their author (RLS); the cross-user counts come from two `SECURITY DEFINER` RPCs. *(done 2026-08-09)*
  - Still open: **displaying the consensus value inline next to FoodPro's** (`320 kcal (FoodPro) · 215 kcal (47 students agree)`) once real flag volume exists and a promotion threshold is picked.
- [ ] **Public stats page** (`/stats.html`) — total items flagged this week, top error categories, % of menu now corrected. Proof we're contributing not extracting.
- [ ] **Weekly digest generator** — outputs a Markdown/PDF of flagged items + suggested corrections. Even sent manually at first, it's a real deliverable to UCR Dining.

### Establish the channel
- [ ] **Draft outreach email** to **Marcus Van Vleet** (Executive Director of Dining & Hospitality) and **Gustavo Plasencia** (Manager, Safety & Sustainability — the title that literally covers nutrition labeling compliance). Pitch as a feedback loop, not a request.
- [ ] **Build a 1-page "About this project" doc** — what the app does, what UCR gets from it (lower data-error rate, surfaces underutilized swipes, reduces waste), and what we're **not** (a marketplace that violates the dining contract). Send alongside the outreach email.
- [ ] **Pitch a 30-min meeting** with **Chef Lanette Dickerson** (Director of Culinary Ops / Executive Chef) once the data-quality stats are real. Bring printed evidence of corrected items.
- [ ] **Soft-link to existing UCR programs** in your copy: **R'Pantry**, **Inland Harvest**, **Swipe Out Hunger** — show we know their ecosystem and want to help their existing initiatives, not invent new ones.

### If they say yes
- [ ] Request **API access to FoodPro nutrition data** (instead of HTML scraping). Probably a JSON export their internal dev team already has.
- [ ] Add **"Working with UCR Dining"** badge in app footer. Massive trust signal + political deterrent to future shutdown attempts.
- [ ] Get listed on **dining.ucr.edu** as a recommended student tool — the canonical "school endorses this" signal.
- [ ] Submit nutrition-labeling **corrections directly via the established channel** instead of digest emails.

### If they say no (or ignore us)
- [ ] **Keep the "Report wrong" button** anyway — crowd-consensus corrections make the app more accurate than FoodPro on its own. Independent value.
- [ ] **Sanity-check kcal values with an AI pass** — GPT-4o-mini at ~$0.0001/item validates suspect entries against USDA norms. Cheap, automatic.
- [ ] **Cross-reference against USDA FoodData Central** — free API, deterministic. Covers most generic items by name match.

### Why this tier matters more than Tier 1
> Tier 1 features (health score, allergens, meal builder) are great but UCR
> can already build those internally if they want. **The accuracy feedback
> loop is something they can't easily replicate** — it requires the
> external app + user community we already have. That's the durable
> advantage and the partnership pitch.

---

## 🛡 Tier 1: Build the bulletproof half of the product

> These features are valuable, used, won't get shut down, and differentiate
> from existing tools. **Do these even if you keep the marketplace** — they're
> the parts that survive a marketplace shutdown.

### Nutrition deep-dive (Swipe UConn is the proof this works)
- [ ] **Personalized health score** 0-99 per item. Take kcal/protein/sodium and weight by user's goal (cut/maintain/bulk + medical conditions).
- [ ] **Allergen avoidance profile** — pick allergens once, every problematic item gets a red badge across the whole app.
- [x] **Meal builder** — stack items from any hall into a plate, see combined macros + goal-aware health score + allergen warnings, log the whole meal at once, and save reusable presets. *(menus.html "Build a plate", done 2026-08-09)*
- [ ] **Compare two items side-by-side**.
- [ ] **Weekly email/PDF report** — calories, protein, top items, hydration.
- [ ] **Goal coaching messages** — "You're under protein this week; here are 3 high-protein items today."
- [ ] **Pre-built dietary profiles**: Vegan, Vegetarian, Halal, Gluten-Free, Pescatarian. One tap to filter everything.

### Discovery / community (Nom is the proof)
- [ ] **Dining hall live status** — "How busy is Glasgow right now?" Even with mocked data, this is a marquee feature.
- [ ] **Hangouts board** — "Going to Glasgow at 6:30, who's coming?" Open list, no DMs needed.
- [ ] **Friend system** — see what your friends are eating / where they're at.
- [ ] **Item ratings** — 1-5 stars per dining-hall dish. Crowd-sourced wisdom of what's actually good.
- [ ] **Photos of items** (user-uploaded) — currently we have station emoji as a fallback.
- [ ] **Favorites notification** — "Your favorite Halal Grilled Chicken is on the menu today."

### Daily life utilities
- [ ] **SRC gym capacity** (Nom does this for UCLA gyms — UCR has the SRC).
- [ ] **Roommate / study-buddy finder** (Nom's "Broccoli AI" is rumored gold).
- [ ] **Campus events board** — link with Highlander Link if API exists.
- [ ] **Streak / gamification** — log every day to keep a streak.

---

## 🎨 Tier 2: First-visit polish (low effort, big perception bump)

- [ ] **Landing page before login**. Right now you land on an OTP form with zero context. Need a 1-screen explanation of what the app is + 3 screenshots/GIFs.
- [ ] **Welcome carousel** after first sign-in — 3 swipeable cards: menus → tracker → marketplace.
- [ ] **Demo seed data** button on profile that loads sample meals/offers/favorites so the UI is non-empty for screenshots.
- [ ] **Better empty states** with illustrations + a clear "Tap here to start" CTA.
- [ ] **FAQ + How-To page** — solves the friction of "what is this app for."
- [ ] **Public changelog** so users see active development.

---

## 🏗 Tier 3: Real production infrastructure

> Right now everything is `localStorage`. Two users can't actually interact.
> You need real backend before any genuine user testing.

- [ ] **Backend chosen + provisioned**. Recommendation: **Supabase** (Postgres + auth + realtime + free tier). Saves you weeks vs rolling your own.
- [ ] **Real OTP email** via Resend or Postmark (Supabase has it built-in via magic links).
- [ ] **DB schema**: `users`, `offers`, `claims`, `meal_logs`, `favorites`, `meal_plans`, `reports`, `messages`, `goals`.
- [ ] **Real-time offer feed** via Supabase Realtime — see new offers without refresh.
- [ ] **In-app messaging** between buyer/seller (don't share handles — keeps PII contained).
- [ ] **Report + block** system + moderator queue.
- [ ] **Soft-delete + audit trail** on bans.
- [ ] **Web push notifications** (PWA-compatible) — claim notifications, favorites-on-menu notifications.
- [ ] **Scheduled scraper via GitHub Actions** instead of manual `python scraper/scrape.py`.

---

## ♿ Tier 4: Accessibility (WCAG 2.2 AA — needed before any real launch)

- [ ] **Full keyboard nav audit** — every interactive element reachable via Tab.
- [ ] **Visible focus indicators** everywhere (current Tailwind defaults often hidden).
- [ ] **Screen reader pass** with NVDA + VoiceOver. Toasts need `aria-live="polite"`, form errors need `aria-describedby`.
- [ ] **Color contrast audit** — verify gold-on-blue and red error states hit 4.5:1 minimum.
- [ ] **Respect `prefers-reduced-motion`** — currently animations always play.
- [ ] **Form labels** properly associated (some currently rely on placeholder).
- [ ] **Skip-to-content** link at top of every page.
- [ ] **Touch targets** ≥ 44×44 px (some icon buttons currently smaller).

---

## ⚡ Tier 5: Performance + Mobile

- [ ] **Replace Tailwind CDN with build step** — ships ~3 MB of unused CSS today, should be ~20 KB after purge.
- [ ] **Subset Material Symbols** — currently loads 200 KB of icon font; you use ~30 glyphs.
- [ ] **Lighthouse audit** mobile + desktop, target ≥ 90 all four categories.
- [ ] **PWA manifest + service worker** — installable from browser, offline menu browsing.
- [ ] **iOS standalone treatment** — proper splash screen, status bar styling, safe-area-inset on bottom nav.
- [ ] **Real-device testing** on iPhone SE (375 px), Pixel, iPad. The browser preview lies.
- [ ] **Skeleton loading shimmer** instead of "Loading menus..." text.
- [ ] **Pull-to-refresh** on mobile feeds.
- [ ] **Haptic feedback** on key actions (`navigator.vibrate(10)` is enough).

---

## 🧪 Tier 6: Quality / DX (for sustaining the project)

- [ ] **Convert to a real framework** (Astro / SvelteKit / Next.js). Static HTML works for a demo; once you have a backend it becomes the wrong tool.
- [ ] **TypeScript** on the JS — currently everything is `.js` with `any`-equivalent types.
- [ ] **Tests** — unit tests on `Hours.status`, `MealLog`, `Goals`. E2E tests on the post-offer + claim flow via Playwright.
- [ ] **CI** on GitHub Actions — lint, type check, run tests, deploy preview per PR.
- [ ] **Error reporting** — Sentry free tier. Right now silent failures stay silent.
- [ ] **Analytics** — Plausible or Umami (privacy-respecting). What pages do users actually use?

---

## 📋 Quick-win pile (an afternoon each)

These don't need any of the above — pick off whenever you want a small visible improvement:

- [ ] Add a **"Share this offer"** button — generates a URL with offer ID, deep-links into marketplace.
- [ ] Add a **"Copy nutrition"** button on the macros dropdown — copy text snippet.
- [ ] Add a **"Why is this closed?"** tooltip on closed venues showing the next opening time.
- [ ] **Splash screen** while data loads — currently flashes "Loading menus..." text.
- [ ] **Sort dropdown** on marketplace — newest / cheapest / closest to expiring.
- [ ] **Item search-history** in menus search — remember the last 5 searches.
- [ ] **Hide claimed offers immediately** with a smooth fade-out animation.
- [ ] Profile page **avatar customizer** — let users pick a color + initials.
- [ ] **Dark mode** toggle.
- [ ] **Print-friendly weekly meal plan** view.

---

## Reality check on time

If you tackle Tiers 0–2 well, the app has a real chance to launch and survive.

If you skip Tier 0, every hour you put into Tiers 1–6 is a coin flip on whether it gets erased when UCR finds out.

**My honest recommendation:** Spend the next 2 hours on Tier 0 only. Decide the marketplace's fate, pick a non-UCR name, and write the ToS draft. Then everything below becomes worth doing.

---

## Sources

- [College students create dining app](https://www.foodservicedirector.com/colleges-universities/college-students-create-dining-app) — Bear Appétit (Berkeley) charity model
- [UC Berkeley shut down student-run meal swipe business](https://www.dailycal.org/news/campus/student-run-meal-swipe-business-shuts-down-after-uc-berkeley-dining-response/article_985402b2-4f70-4341-b4ca-6a3255d5deb5.html) — UBerk Eats precedent, Nov 2025
- [Columbia students address food insecurity with app](https://www.thecornellreview.org/columbia-university-students-address-food-insecurity-with-app-meal-plan-sharing/) — donor/receiver model
- [Student-run BruinDining shuts down after UCLA compliance request](https://dailybruin.com/2025/02/17/student-run-bruindining-app-shuts-down-amid-policy-compliance-request-from-ucla) — UCLA branding shutdown
- [Yale dining hall menu app](https://yaledailynews.com/articles/new-student-built-app-aims-to-make-dining-hall-menus-more-accessible)
- [UConn Swipe — nutrition app](https://today.uconn.edu/2026/04/first-year-business-student-invites-uconn-diners-to-swipe-for-easy-dining-hall-nutrition-info/)
- [Swipe Out Hunger](https://swipehunger.org/ourwork/faq/) — 80-school donation model
- [Nom: Dining on App Store](https://apps.apple.com/us/app/nom-dining-uci-ucsd-ucla/id1665386667) — 4.5★ feature set
- [Swipe Dining](https://swipedining.com/) — nutrition focus, UConn
