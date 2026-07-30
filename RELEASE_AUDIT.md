# ScottySwipes — Release Audit

Status check before any public launch to real UCR students. Items are
graded **🛑 BLOCKER**, **⚠️ MUST-FIX**, **○ SHOULD-FIX**, **· NICE-TO-HAVE**.

---

## 1. Legal & Policy

| | Item | Status |
|---|---|---|
| 🛑 | **UCR Housing & Dining Contract** explicitly read for the current AY. Confirmed whether transferring meal swipes / dining dollars is prohibited. | ❌ Not done |
| 🛑 | Trademark check on "ScottySwipes" — `Scotty the Bear` is a UCR mascot. Either get a use license, pivot the name, or accept C&D risk. | ❌ Not done |
| ⚠️ | Terms of Service drafted. Explicitly: (a) platform is not party to transactions, (b) users assume all risk, (c) compliance with UCR policy is the user's responsibility, (d) prohibited uses (no harassment, no underage, no scams). | ❌ Not done |
| ⚠️ | Privacy Policy drafted. What data is collected (email, contact handle, offers posted, meals logged), retention period, third-party sharing (none), data-deletion process. | ❌ Not done |
| ⚠️ | If anyone under 18 might use it (rare at UCR but possible), COPPA-style disclosure / restriction. | ❌ Not done |
| ⚠️ | FERPA: ScottySwipes does NOT receive FERPA-protected records from UCR. But if any UCR-affiliated person works on it, document that no education records flow through. | ❌ Not done |
| ○ | DMCA contact / abuse@ email set up. | ❌ Not done |
| ○ | Sales-tax / cash-handling: peer-to-peer cash exchanges between students don't usually trigger filings, but if the platform ever takes a cut, that's commerce. | N/A today |

## 2. Authentication & Identity

| | Item | Status |
|---|---|---|
| 🛑 | Login is **UI-only** — anyone can type any `@ucr.edu` email and hit "verify". No OTP is actually sent or checked. | ❌ Critical gap |
| 🛑 | Sessions stored client-side in `localStorage` only — no server signing, no rotation, no revocation. | ❌ Critical gap |
| ⚠️ | Email verification service chosen (Postmark / SendGrid / Resend / SES). | ❌ Not chosen |
| ⚠️ | Rate limiting on OTP send + verify (3 attempts / 5 min / IP + email). | ❌ Not built |
| ⚠️ | Sign-in throttling to prevent enumeration of @ucr.edu accounts. | ❌ Not built |
| ⚠️ | Sign-out invalidates server-side session (currently just clears localStorage). | ❌ Not built |
| ○ | Optional: SSO via UCR Shibboleth/CAS would be the ideal auth path but is gated on UCR's cooperation. | Future |

## 3. Backend & Data

| | Item | Status |
|---|---|---|
| 🛑 | **No backend exists.** Offers, meal logs, favorites all live in `localStorage`. Different devices/browsers see different data. Two students can't actually transact through the platform — they only see their own seed data. | ❌ Architectural |
| ⚠️ | Database picked (Supabase / Firebase / Postgres + Hasura). | ❌ Not chosen |
| ⚠️ | Schema designed: `users`, `offers`, `claims`, `meal_logs`, `favorites`, `meal_plans`, `reports`. With foreign keys, indexes, soft-delete columns. | ❌ Not done |
| ⚠️ | API design: REST or GraphQL or tRPC. Auth on every endpoint. | ❌ Not done |
| ⚠️ | Migration strategy / rollback plan. | ❌ Not done |
| ⚠️ | Backups: daily full + point-in-time recovery for at least 14 days. | ❌ Not done |
| ○ | Real-time updates for the marketplace feed (Supabase Realtime / Pusher / Websockets). Without this, claim races are possible. | ❌ Not done |

## 4. Trust & Safety

| | Item | Status |
|---|---|---|
| 🛑 | **Report-and-block flow.** Every offer card needs a "Report" affordance. Reporters can flag scam / harassment / off-platform issues. Reports route to a moderator queue. | ❌ Not built |
| ⚠️ | Soft-ban / hard-ban infrastructure: a flagged user account can be suspended without losing audit trail. | ❌ Not built |
| ⚠️ | Block-user feature so a buyer/seller never sees offers from someone they've blocked. | ❌ Not built |
| ⚠️ | Trust score / completion rate (% of claims that resulted in successful meetup according to both parties). Requires post-meetup "Did this go well?" prompt. | ❌ Not built |
| ⚠️ | Anti-spam: max 3 active offers per user, throttle on posting (1/min, 10/day). | ❌ Partial — TTL only |
| ○ | Image verification: optional photo of student ID at registration (held server-side, deleted after verification). | ❌ Not built |
| ○ | Two-party confirmation: claimer marks "received", seller marks "delivered". Without both, no trust credit. | ❌ Not built |

## 5. Security

| | Item | Status |
|---|---|---|
| 🛑 | XSS surface in user-supplied content. Currently `escapeHtml` is applied in render, but every new user-supplied field needs auditing. Add a CSP header. | ⚠️ Partial |
| ⚠️ | CSRF protection on state-changing endpoints (once a backend exists). | ❌ N/A yet |
| ⚠️ | All inputs server-side validated (don't trust client-side `required` attributes). | ❌ N/A yet |
| ⚠️ | Secrets management: API keys never in repo, use env vars + a secret store. | ❌ Not started |
| ⚠️ | HTTPS everywhere, HSTS header, secure cookies. | ❌ Not deployed |
| ⚠️ | Dependency scanning (Dependabot / Snyk). Today the dependency surface is minuscule (CDN Tailwind + Material Symbols) — that grows once a backend exists. | ❌ Not configured |
| ○ | Audit log of administrative actions (bans, refunds-style reversals). | ❌ Future |

## 6. Privacy

| | Item | Status |
|---|---|---|
| ⚠️ | What's PII: email, name (derived), contact handle (Instagram / iMessage). Retention: keep email/contact while active; delete on account deletion within 30 days. Document this. | ❌ Not documented |
| ⚠️ | "Download my data" + "Delete my account" buttons in profile (GDPR-style even though not legally required at a CA public-school adjacent context). | ❌ Not built |
| ⚠️ | No third-party analytics on auth-gated pages until consent banner. (Plausible / Fathom are privacy-respecting alternatives.) | ❌ Not started |
| ⚠️ | Contact handle reveal: today the marketplace reveals `@handle` on claim. Consider in-platform messaging instead so handles never go through the wire — bigger lift but eliminates a class of harassment. | ⚠️ Design issue |

## 7. Accessibility (WCAG 2.2 AA)

| | Item | Status |
|---|---|---|
| ⚠️ | All interactive elements keyboard-reachable + focus-visible. Currently menu rows use `role="button" tabindex="0"` and respond to Enter/Space — good. Verify all other custom-controls. | ⚠️ Partial |
| ⚠️ | Color contrast audit. The gold-on-blue and orange alert tones need verification at AA (4.5:1 body, 3:1 large). | ❌ Not audited |
| ⚠️ | Screen-reader pass with NVDA + VoiceOver: form labels, button names, error announcements, status badges. | ❌ Not done |
| ⚠️ | Reduced-motion: countdown timer + animations should respect `prefers-reduced-motion`. | ❌ Not implemented |
| ⚠️ | Form errors must be programmatically associated (`aria-describedby`) not just colored red. | ⚠️ Partial |
| ○ | Skip-to-content link. | ❌ Not done |

## 8. Mobile / Responsive

| | Item | Status |
|---|---|---|
| ⚠️ | Real-device pass on iPhone SE width (375px) + Pixel + iPad. Today everything is Tailwind-responsive in design but never tested on hardware. | ❌ Not done |
| ⚠️ | Touch target sizes ≥ 44×44px (Material Symbols icons + small chips need verification). | ❌ Not audited |
| ⚠️ | iOS Safari quirks: sticky positioning, `100dvh` viewport units, safe-area-inset on bottom nav. | ⚠️ Partial |
| ○ | PWA manifest + service worker for offline menu browsing. | ❌ Not built |
| ○ | Native app wrapper (Capacitor) if app-store presence matters. | Future |

## 9. Performance

| | Item | Status |
|---|---|---|
| ⚠️ | **Tailwind via CDN** ships ~3 MB of unused CSS. Build step (Tailwind CLI or PostCSS) to ship a purged ~20 KB stylesheet. | ❌ Not done |
| ⚠️ | `menus-data.js` is 60 KB and inlined; OK for now. Will grow as more days are added. Lazy-load future-day items. | ⚠️ Watch |
| ⚠️ | Material Symbols web font is 200 KB+. Subset to only used glyphs. | ❌ Not done |
| ⚠️ | Lighthouse pass (mobile + desktop) targeting ≥90 across all four pillars. | ❌ Not done |
| ○ | Image optimization (currently no images, but if avatars/menu photos added later, needs WebP + responsive sizes). | N/A |

## 10. Data Pipeline (scraper)

| | Item | Status |
|---|---|---|
| ⚠️ | Scheduled refresh (cron / GitHub Actions). Currently a manual `python scraper/scrape.py` invocation. | ❌ Not built |
| ⚠️ | Failure alerting if FoodPro returns 0 items unexpectedly (vs. genuinely closed). | ⚠️ Minimal — error string only |
| ⚠️ | FoodPro change detection: if their DOM changes, the scraper silently returns empty menus. Add a heartbeat check that compares against last-known item count. | ❌ Not built |
| ⚠️ | Respect for FoodPro: current 0.6s delay + ~6-worker concurrency is polite for once-daily runs. Document this in a sysadmin note in case UCR asks. | ⚠️ Partial — README mentions it |
| ○ | Mirror dining-hours from `dining.ucr.edu/dining-hours` instead of hard-coding (current hours snapshot is from May 2026 and will drift). | ❌ Hard-coded |
| · | Whitelist / blacklist for known-bad FoodPro entries (currently we flag at >1500 kcal/serving — but specific recipes that are reliably wrong could be patched). | Future |

## 11. Operations

| | Item | Status |
|---|---|---|
| ⚠️ | Hosting decided. Static frontend works on GitHub Pages / Vercel / Netlify for free. Backend needs a paid tier eventually. | ❌ Not done |
| ⚠️ | Custom domain (e.g. `scottyswipes.com`) registered. | ❌ Not done |
| ⚠️ | SSL cert (free via Let's Encrypt or hosting provider). | ❌ Auto with most hosts |
| ⚠️ | Uptime monitoring (UptimeRobot free tier). | ❌ Not set up |
| ⚠️ | Error reporting (Sentry free tier). | ❌ Not set up |
| ⚠️ | Logging: requests, auth events, claim flow, scraper runs. | ❌ Not set up |
| ⚠️ | Customer support channel — at minimum a `help@scottyswipes...` email mailbox monitored daily. | ❌ Not set up |
| ⚠️ | Incident-response runbook: what happens when (a) the marketplace gets reported scams, (b) FoodPro changes DOM, (c) auth provider has an outage, (d) the school sends a C&D. | ❌ Not written |
| ○ | Status page (statuspage.io / a static page on the domain). | ❌ Not done |

## 12. Code & QA

| | Item | Status |
|---|---|---|
| ⚠️ | **No tests.** Even smoke tests on Hours.status, MealLog.add, Favorites.toggle would catch regressions. | ❌ Not started |
| ⚠️ | Build pipeline / CI (GitHub Actions): lint, type-check, run tests, deploy preview. | ❌ Not started |
| ⚠️ | Pre-commit hooks: format, eslint, no console.log in shipped code. | ❌ Not started |
| ○ | Convert from plain HTML to a real framework (Next.js / Astro / SvelteKit) once the backend lands — easier to reason about, easier to add tests. | Future |
| ○ | Type safety: migrate frontend JS to TypeScript. | Future |

## 13. Launch readiness

| | Item | Status |
|---|---|---|
| 🛑 | Pilot user group identified (5–10 friends willing to test for a week before public). | ❌ Not done |
| ⚠️ | Onboarding: first-visit walkthrough explaining each page. Currently you land in the marketplace cold. | ❌ Not built |
| ⚠️ | Empty-state polish for every screen — first-time users see nothing in tracker/favorites/meal-plan and need direction. | ⚠️ Partial |
| ⚠️ | Help / FAQ page. | ❌ Not built |
| ⚠️ | Announcement plan: when, where, what channels (Subreddit / Discord / class GroupMe). Honest framing of risks. | ❌ Not done |

---

## Recommended priority order

If the legal/policy path clears (item 1.1), this is roughly the order I'd ship in:

1. **Backend** (DB + auth + offer CRUD via API). Without this nothing else is real. — *weeks*
2. **Real OTP email** + rate limiting. — *days*
3. **Trust & safety MVP**: report button, mod queue, block. — *days–week*
4. **Privacy + ToS pages, account deletion**. — *days*
5. **Pilot with 5–10 friends**. — *week, gates everything else*
6. **Hosting + monitoring + error reporting**. — *days*
7. **Accessibility + mobile real-device pass**. — *days*
8. **Build pipeline + tests**. — *ongoing*
9. **Soft launch to a single class / dorm**. *Then iterate.*

The menu-browser + tracker pieces are arguably ready to ship *as a standalone tool* even without the marketplace — fewer policy risks, simpler scope. That could be a useful staged release.
