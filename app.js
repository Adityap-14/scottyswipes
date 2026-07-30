// Shared state + utilities for ScottySwipes pages.
// Lives in localStorage so refresh/navigation doesn't wipe data.

(function (global) {
  'use strict';

  const KEYS = {
    session:   'ss.session',
    offers:    'ss.offers',
    log:       'ss.meallog',
    favorites: 'ss.favorites',
    plan:      'ss.mealplan',
    goals:     'ss.goals',
    claims:    'ss.claims',
  };

  // ----- low-level storage --------------------------------------------------
  const Store = {
    read(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        if (raw == null) return fallback;
        const v = JSON.parse(raw);
        return v == null ? fallback : v;
      } catch { return fallback; }
    },
    write(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch (e) { console.warn('Store.write failed:', e); }
    },
    clear() {
      Object.values(KEYS).forEach(k => localStorage.removeItem(k));
    },
  };

  // ----- session ------------------------------------------------------------
  const Session = {
    get() { return Store.read(KEYS.session); },
    email() { return this.get()?.email || null; },
    signIn(email) {
      Store.write(KEYS.session, { email, signed_in_at: Date.now() });
    },
    signOut() { localStorage.removeItem(KEYS.session); },
    requireOrRedirect(loginUrl = 'login.html') {
      if (!this.email()) { window.location.href = loginUrl; return false; }
      return true;
    },
  };

  // ----- offers (marketplace) ----------------------------------------------
  // Seed offers so the marketplace doesn't look empty on first visit.
  // Marketplace categories (the only three that work given the 1-swipe-per-hour
  // rule and which venues accept what — see RELEASE_AUDIT.md):
  //   meal_swipe    : seller uses swipe to pick up to-go combo (Noods / Savor)
  //   guest_swipe   : seller guest-swipes buyer into dine-in OR picks up to-go
  //   dining_dollars: seller buys items at HUB, Scotty's, etc. with their $
  const OFFER_SEEDS = [
    { id: 'seed-1', kind: 'offer',   user: 'John D.',   initials: 'JD', type: 'meal_swipe',     venue: 'savor',    location: 'Savor',           value: 'Savor combo to-go',        price: '$7 Cash',   notes: 'Heading there at 6pm anyway, can grab one extra.',            payments: ['venmo','cash'],            tags: ['To-go'],            contact: '@johnd_ucr',  posted_at: Date.now() - 5*60_000 },
    { id: 'seed-2', kind: 'offer',   user: 'Sarah W.',  initials: 'SW', type: 'guest_swipe',    venue: 'glasgow',  location: 'Glasgow',         value: 'Guest swipe into Glasgow', price: '$8 Cash',   notes: 'Bringing my girlfriend in, can take one more.',                payments: ['venmo'],                   tags: ['Dinner 7pm'],       contact: '@sarahw',     posted_at: Date.now() - 35*60_000 },
    { id: 'seed-3', kind: 'offer',   user: 'Marcus R.', initials: 'MR', type: 'dining_dollars', venue: 'hub',      location: 'HUB Plaza',       value: '$15 of HUB food',          price: '$8 Cash',   notes: '',                                                            payments: ['venmo','zelle','cashapp'], tags: ['HUB'],               contact: '@marcus_rr',  posted_at: Date.now() - 12*60_000 },
    { id: 'seed-4', kind: 'offer',   user: 'Aisha P.',  initials: 'AP', type: 'meal_swipe',     venue: 'noods',    location: 'Noods',           value: 'Noods bowl to-go',         price: '$8 Cash',   notes: 'Closing-time pickup, last call ~11:45pm.',                    payments: ['venmo','cash'],            tags: ['Late-night'],       contact: '@aishap',     posted_at: Date.now() - 18*60_000 },
    { id: 'seed-5', kind: 'request', user: 'Tyrell K.', initials: 'TK', type: 'dining_dollars', venue: 'scottys',  location: "Scotty's Market", value: '$20 from Scotty\'s',       price: '$10 Cash',  notes: 'Need protein bars + drinks for SRC. Will Venmo right after.', payments: ['venmo','cashapp'],         tags: ['Asking'],           contact: '@tyrellk',    posted_at: Date.now() - 8*60_000 },
    { id: 'seed-6', kind: 'request', user: 'Priya S.',  initials: 'PS', type: 'guest_swipe',    venue: 'lothian',  location: 'Lothian',         value: 'Guest swipe to Lothian',   price: '$7 Cash',   notes: 'Just need someone to walk me in around 7pm.',                 payments: ['venmo','cash'],            tags: ['Tonight'],          contact: '@priyas',     posted_at: Date.now() - 22*60_000 },
  ];
  const OFFER_TTL_MS = 60 * 60 * 1000; // 1 hour per the PRD

  const Offers = {
    // Stamp the static seed list with timestamps relative to NOW, so they live
    // in the 1-hour active window when the user first sees them. Spreads each
    // seed between 5-35 minutes ago so the countdown timers aren't identical.
    _freshSeeds() {
      const now = Date.now();
      return OFFER_SEEDS.map((s, i) => ({
        ...s,
        posted_at: now - ((i * 7 + 5) * 60 * 1000),
      }));
    },
    _seedIfEmpty() {
      if (Store.read(KEYS.offers) == null) Store.write(KEYS.offers, this._freshSeeds());
    },
    _readAll() {
      this._seedIfEmpty();
      let all = Store.read(KEYS.offers, []);
      // If every offer is expired/claimed AND the user has never posted their
      // own offer, regenerate fresh seed timestamps so the demo isn't empty.
      // User-posted offers (id starts with "u-") are preserved as-is.
      const now = Date.now();
      const anyActive       = all.some(o => !o.claimed && (now - o.posted_at) < OFFER_TTL_MS);
      const anyUserPosted   = all.some(o => String(o.id).startsWith('u-'));
      if (!anyActive && !anyUserPosted) {
        all = this._freshSeeds();
        Store.write(KEYS.offers, all);
      }
      return all;
    },
    active() {
      const now = Date.now();
      return this._readAll().filter(o => !o.claimed && (now - o.posted_at) < OFFER_TTL_MS);
    },
    add(offer) {
      const all = this._readAll();
      const newOffer = {
        ...offer,
        id: 'u-' + Date.now(),
        posted_at: Date.now(),
        tags: offer.tags || ['Just Posted'],
      };
      all.unshift(newOffer);
      Store.write(KEYS.offers, all);
      return newOffer;
    },
    claim(id) {
      const all = this._readAll();
      const o = all.find(x => x.id === id);
      if (o) { o.claimed = true; o.claimed_at = Date.now(); Store.write(KEYS.offers, all); }
      return o;
    },
    msRemaining(offer) {
      return Math.max(0, OFFER_TTL_MS - (Date.now() - offer.posted_at));
    },
  };

  // ----- meal log (tracker) -------------------------------------------------
  // Calories aren't in our scraped data — FoodPro has them on per-item label
  // pages we don't follow. Until we wire that, estimate by station/dietary.
  function estimateKcal(item) {
    const station = (item.station || '').toLowerCase();
    const dietary = item.dietary || [];
    if (/grill|carvery/.test(station)) return 480;
    if (/wok|noodle/.test(station))    return 550;
    if (/hot plate/.test(station))     return 420;
    if (/salad|deli/.test(station))    return 290;
    if (/sweet|treat|dessert/.test(station)) return 310;
    if (/soup/.test(station))          return 180;
    if (/pizza/.test(station))         return 380;
    if (dietary.includes('vegan'))     return 320;
    return 360;
  }
  function estimateProtein(item) {
    const station = (item.station || '').toLowerCase();
    const dietary = item.dietary || [];
    if (/grill|carvery/.test(station)) return 35;
    if (/wok|noodle/.test(station))    return 22;
    if (/hot plate/.test(station))     return 25;
    if (dietary.includes('vegan'))     return 12;
    if (/salad/.test(station))         return 16;
    return 18;
  }
  function estimateCarbs(item) {
    const station = (item.station || '').toLowerCase();
    const dietary = item.dietary || [];
    if (/grill|carvery/.test(station))       return 22;
    if (/wok|noodle/.test(station))          return 68;
    if (/hot plate/.test(station))           return 45;
    if (/salad|deli/.test(station))          return 20;
    if (/sweet|treat|dessert/.test(station)) return 48;
    if (/soup/.test(station))                return 18;
    if (/pizza/.test(station))               return 45;
    if (dietary.includes('vegan'))           return 42;
    return 38;
  }
  function estimateFat(item) {
    const station = (item.station || '').toLowerCase();
    const dietary = item.dietary || [];
    if (/grill|carvery/.test(station))       return 22;
    if (/wok|noodle/.test(station))          return 18;
    if (/hot plate/.test(station))           return 16;
    if (/salad|deli/.test(station))          return 12;
    if (/sweet|treat|dessert/.test(station)) return 14;
    if (/soup/.test(station))                return 6;
    if (/pizza/.test(station))               return 16;
    if (dietary.includes('vegan'))           return 10;
    return 14;
  }

  const MealLog = {
    list() { return Store.read(KEYS.log, []); },
    add(item) {
      const entry = {
        id: 'm-' + Date.now(),
        name: item.name,
        location_id: item.location_id || null,
        location_name: item.location_name || null,
        meal: item.meal || 'Snack',
        station: item.station || '',
        dietary: item.dietary || [],
        kcal: item.kcal ?? estimateKcal(item),
        protein_g: item.protein_g ?? estimateProtein(item),
        carbs_g: item.carbs_g ?? estimateCarbs(item),
        fat_g: item.fat_g ?? estimateFat(item),
        logged_at: Date.now(),
      };
      const list = this.list();
      list.unshift(entry);
      Store.write(KEYS.log, list);
      return entry;
    },
    remove(id) {
      Store.write(KEYS.log, this.list().filter(i => i.id !== id));
    },
    // Identifier we use to consider two logs "the same item" — same dish at
    // the same venue. Different days are still different (caller checks date).
    _key(item) {
      return `${(item.location_id || '').toLowerCase()}::${(item.name || '').toLowerCase().trim()}`;
    },
    todayCountOf(item) {
      const start = new Date(); start.setHours(0,0,0,0);
      const k = this._key(item);
      return this.list().filter(i =>
        i.logged_at >= start.getTime() && this._key(i) === k
      ).length;
    },
    removeAllToday(item) {
      const start = new Date(); start.setHours(0,0,0,0);
      const k = this._key(item);
      const kept = this.list().filter(i => {
        if (i.logged_at < start.getTime()) return true;
        return this._key(i) !== k;
      });
      Store.write(KEYS.log, kept);
    },
    // Remove the SINGLE most-recent log of this item today (for "-1" button).
    removeOneToday(item) {
      const start = new Date(); start.setHours(0,0,0,0);
      const k = this._key(item);
      const list = this.list();
      // Find the most recent matching log (list is unshift-ordered = newest first)
      const idx = list.findIndex(i => i.logged_at >= start.getTime() && this._key(i) === k);
      if (idx === -1) return null;
      const removed = list.splice(idx, 1)[0];
      Store.write(KEYS.log, list);
      return removed;
    },
    clear() { localStorage.removeItem(KEYS.log); },
    todayTotals() {
      const start = new Date(); start.setHours(0,0,0,0);
      const today = this.list().filter(i => i.logged_at >= start.getTime());
      // Round at the source — floating-point sums (0.1 + 0.2 = 0.30000000000000004)
      // would otherwise leak into every display surface.
      const sum = (key) => today.reduce((s, i) => s + (i[key] || 0), 0);
      const round1 = (n) => Math.round(n * 10) / 10;
      return {
        count: today.length,
        kcal:      Math.round(sum('kcal')),
        protein_g: round1(sum('protein_g')),
        carbs_g:   round1(sum('carbs_g')),
        fat_g:     round1(sum('fat_g')),
        items: today,
      };
    },
  };

  // ----- favorites ---------------------------------------------------------
  // Identifier is `${location_id}::${normalized_name}` so the same dish at the
  // same venue is the same favorite regardless of which day's menu it appears in.
  function favoriteId(item) {
    return `${(item.location_id || '').toLowerCase()}::${(item.name || '').toLowerCase().trim()}`;
  }
  const Favorites = {
    list() { return Store.read(KEYS.favorites, []); },
    has(item) { return this.list().includes(favoriteId(item)); },
    toggle(item) {
      const id = favoriteId(item);
      const list = this.list();
      const idx = list.indexOf(id);
      if (idx === -1) list.push(id);
      else list.splice(idx, 1);
      Store.write(KEYS.favorites, list);
      return idx === -1;  // true if newly added
    },
    count() { return this.list().length; },
    clear() { localStorage.removeItem(KEYS.favorites); },
    // Given the loaded MENU_DATA for a date, return the items currently on the
    // menu that the user has favorited. Used for the "favorites today" banner.
    onMenu(locationsForDate) {
      const favs = new Set(this.list());
      const hits = [];
      for (const loc of locationsForDate || []) {
        for (const item of loc.items || []) {
          if (favs.has(favoriteId({ location_id: loc.id, name: item.name }))) {
            hits.push({ ...item, location_id: loc.id, location_name: loc.name });
          }
        }
      }
      return hits;
    },
  };

  // ----- meal plan ----------------------------------------------------------
  // Planned meals: things you intend to eat today. Separate from MealLog so the
  // calorie ring counts only what was *actually* eaten. "Mark eaten" moves a
  // planned item over to the log.
  const MealPlan = {
    list() { return Store.read(KEYS.plan, []); },
    today() {
      const start = new Date(); start.setHours(0,0,0,0);
      return this.list().filter(p => p.planned_at >= start.getTime());
    },
    add(item) {
      const entry = {
        id: 'plan-' + Date.now(),
        name: item.name,
        location_id: item.location_id || null,
        location_name: item.location_name || null,
        meal: item.meal || '',
        station: item.station || '',
        dietary: item.dietary || [],
        kcal: item.kcal ?? estimateKcal(item),
        protein_g: item.protein_g ?? estimateProtein(item),
        planned_at: Date.now(),
      };
      const list = this.list();
      list.unshift(entry);
      Store.write(KEYS.plan, list);
      return entry;
    },
    remove(id) { Store.write(KEYS.plan, this.list().filter(p => p.id !== id)); },
    markEaten(id) {
      const planned = this.list().find(p => p.id === id);
      if (!planned) return null;
      const logged = MealLog.add(planned);
      this.remove(id);
      return logged;
    },
    todayTotals() {
      const items = this.today();
      const round1 = (n) => Math.round(n * 10) / 10;
      return {
        count: items.length,
        kcal:      Math.round(items.reduce((s, i) => s + (i.kcal || 0), 0)),
        protein_g: round1(items.reduce((s, i) => s + (i.protein_g || 0), 0)),
        items,
      };
    },
    clear() { localStorage.removeItem(KEYS.plan); },
  };

  // ----- goals (customizable nutrition + hydration targets) ----------------
  const DEFAULT_GOALS = Object.freeze({
    // Defaults aimed at the median active student so the tracker isn't blank
    // on day one — but `customized: false` lets the UI nudge the user to
    // personalize before relying on the score.
    kcal: 2200,
    protein_g: 140,
    carbs_g: 260,
    fat_g: 70,
    water_glasses: 8,
    body_goal: 'maintain',           // 'cut' | 'maintain' | 'bulk' — drives HealthScore weights
    avoid_allergens: [],             // ['milk','eggs','fish','shellfish','tree_nuts','peanuts','wheat','soybeans','sesame']
    dietary_pref: null,              // 'vegan' | 'vegetarian' | 'gluten_free' | 'halal' | null
    customized: false,               // becomes true the first time the user saves Goals
  });
  const Goals = {
    get() {
      const stored = Store.read(KEYS.goals, {}) || {};
      return { ...DEFAULT_GOALS, ...stored };
    },
    set(partial) {
      const merged = { ...this.get(), ...partial };
      // Clamp to sane ranges so a fat-fingered 99999 doesn't break the UI
      merged.kcal          = Math.max(800,  Math.min(8000, Number(merged.kcal)          || DEFAULT_GOALS.kcal));
      merged.protein_g     = Math.max(20,   Math.min(500,  Number(merged.protein_g)     || DEFAULT_GOALS.protein_g));
      merged.carbs_g       = Math.max(20,   Math.min(800,  Number(merged.carbs_g)       || DEFAULT_GOALS.carbs_g));
      merged.fat_g         = Math.max(10,   Math.min(300,  Number(merged.fat_g)         || DEFAULT_GOALS.fat_g));
      merged.water_glasses = Math.max(1,    Math.min(20,   Number(merged.water_glasses) || DEFAULT_GOALS.water_glasses));
      if (!['cut','maintain','bulk'].includes(merged.body_goal)) merged.body_goal = 'maintain';
      if (!Array.isArray(merged.avoid_allergens)) merged.avoid_allergens = [];
      merged.customized = true;       // user has now made a deliberate choice
      Store.write(KEYS.goals, merged);
      return merged;
    },
    reset() { localStorage.removeItem(KEYS.goals); return this.get(); },
    DEFAULTS: DEFAULT_GOALS,
  };

  // ----- Health score (0-99 per item, personalized to body_goal) -----------
  // Inspired by UConn's Swipe app. The score weights protein quality, calorie
  // density, sodium, fiber, and sugar — with weights shifting based on whether
  // the user is cutting, maintaining, or bulking.
  const HealthScore = {
    compute(item, goals = Goals.get()) {
      if (!item || item.kcal == null) return null;
      const kcal     = +item.kcal;
      const protein  = +item.protein_g  || 0;
      const sodium   = +item.sodium_mg  || 0;
      const fiber    = +item.fiber_g    || 0;
      const sugars   = +item.sugars_g   || 0;
      const fat      = +item.fat_g      || 0;
      const satFat   = +item.saturated_fat_g || 0;

      // Protein density (g per 100 kcal). Athletes / bulkers want this high.
      const proteinDensity = kcal > 0 ? (protein / kcal) * 100 : 0;
      // Energy density (kcal per gram of total macros)
      const fiberPerKcal   = kcal > 0 ? (fiber / kcal) * 1000 : 0;
      const sodiumPerKcal  = kcal > 0 ? (sodium / kcal) : 0;
      const sugarPerKcal   = kcal > 0 ? (sugars / kcal) * 100 : 0;

      // Goal-weighted scoring buckets. Each bucket is 0-1 then weighted.
      const w = WEIGHTS[goals.body_goal] || WEIGHTS.maintain;

      const proteinScore = Math.min(1, proteinDensity / 6);   // 6g/100kcal = perfect
      const fiberScore   = Math.min(1, fiberPerKcal / 4);     // 4g/1000kcal = perfect
      const sodiumScore  = Math.max(0, 1 - sodiumPerKcal / 2); // 2mg/kcal = bad
      const sugarScore   = Math.max(0, 1 - sugarPerKcal / 6); // 6g/100kcal = bad
      const satFatScore  = Math.max(0, 1 - (satFat / Math.max(fat, 1)));

      // Calorie context: how close is this to a "good single item" budget?
      // Cutter wants smaller items, bulker tolerates bigger ones.
      const idealKcal = { cut: 350, maintain: 500, bulk: 700 }[goals.body_goal] || 500;
      const kcalDiff = Math.abs(kcal - idealKcal) / idealKcal;
      const calScore = Math.max(0, 1 - kcalDiff * 0.5);  // smooth penalty

      const raw =
        w.protein  * proteinScore +
        w.fiber    * fiberScore +
        w.sodium   * sodiumScore +
        w.sugar    * sugarScore +
        w.satfat   * satFatScore +
        w.calorie  * calScore;

      return Math.max(1, Math.min(99, Math.round(raw * 100)));
    },
    badgeFor(score) {
      if (score == null) return { tone: 'gray',   label: '—',  text: 'No data' };
      if (score >= 80)   return { tone: 'green',  label: score, text: 'Great pick' };
      if (score >= 60)   return { tone: 'yellow', label: score, text: 'Decent' };
      if (score >= 40)   return { tone: 'orange', label: score, text: 'Okay'    };
      return                    { tone: 'red',    label: score, text: 'Heavy'   };
    },
  };
  // Weights per body goal — must sum to 1.0
  const WEIGHTS = {
    cut:      { protein: 0.30, calorie: 0.30, sodium: 0.15, sugar: 0.10, fiber: 0.10, satfat: 0.05 },
    maintain: { protein: 0.25, calorie: 0.20, sodium: 0.15, sugar: 0.15, fiber: 0.15, satfat: 0.10 },
    bulk:     { protein: 0.40, calorie: 0.10, sodium: 0.10, sugar: 0.10, fiber: 0.20, satfat: 0.10 },
  };

  // ----- Allergens / dietary preference checker ----------------------------
  const ALLERGEN_LABEL = {
    milk: 'Milk', eggs: 'Eggs', fish: 'Fish', shellfish: 'Shellfish',
    tree_nuts: 'Tree Nuts', peanuts: 'Peanuts', wheat: 'Wheat',
    soybeans: 'Soybeans', sesame: 'Sesame',
  };
  const Allergens = {
    LABELS: ALLERGEN_LABEL,
    // Returns the list of allergens this user wants to avoid that THIS item contains.
    conflicts(item, goals = Goals.get()) {
      const avoid = new Set(goals.avoid_allergens || []);
      return (item.allergens || []).filter(a => avoid.has(a));
    },
    // Does this item violate the user's dietary preference?
    violatesPref(item, goals = Goals.get()) {
      const pref = goals.dietary_pref;
      if (!pref) return false;
      const has = (tag) => (item.dietary || []).includes(tag);
      // Item must AFFIRMATIVELY claim the tag — if not stated, treat as suspect
      if (pref === 'vegan')        return !has('vegan');
      if (pref === 'vegetarian')   return !has('vegan') && !has('vegetarian');
      if (pref === 'gluten_free')  return !has('gluten_free');
      if (pref === 'halal')        return !has('halal');
      return false;
    },
    // Convenience: is this item "safe" for the user (no allergen conflict AND meets pref)?
    isSafe(item, goals) {
      return this.conflicts(item, goals).length === 0 && !this.violatesPref(item, goals);
    },
  };

  // ----- claims (post-claim meetup state) ----------------------------------
  // When a buyer claims an offer, we persist a claim record so the meetup page
  // can show offer details + contact and let either party mark complete.
  const Claims = {
    list() { return Store.read(KEYS.claims, []); },
    get(id) { return this.list().find(c => c.id === id) || null; },
    create(offer, opts = {}) {
      const claim = {
        id: 'c-' + Date.now(),
        offer_id: offer.id,
        offer_snapshot: { ...offer },
        buyer_email: Session.email() || null,
        status: 'pending',           // pending | met | cancelled
        meetup_location: opts.meetup_location || offer.location,
        meetup_time: opts.meetup_time || null,
        message: opts.message || '',
        created_at: Date.now(),
      };
      const list = this.list();
      list.unshift(claim);
      Store.write(KEYS.claims, list);
      return claim;
    },
    update(id, patch) {
      const list = this.list();
      const claim = list.find(c => c.id === id);
      if (!claim) return null;
      Object.assign(claim, patch, { updated_at: Date.now() });
      Store.write(KEYS.claims, list);
      return claim;
    },
    markComplete(id) { return this.update(id, { status: 'met', met_at: Date.now() }); },
    cancel(id)       { return this.update(id, { status: 'cancelled', cancelled_at: Date.now() }); },
  };

  // ----- hours / open-closed logic -----------------------------------------
  // hours object example:
  //   { mon_fri: "Lunch 11:00am–2:30pm · Dinner 5:00pm–10:00pm", sat_sun: "Closed" }
  // We pick the key matching today's weekday, regex out time ranges, and
  // compare against current minutes-of-day. Handles ranges that cross midnight.
  const WEEKDAY = ['sun','mon','tue','wed','thu','fri','sat'];

  const Hours = {
    status(hoursObj, when = new Date()) {
      if (!hoursObj) return { open: null, label: 'Hours unknown', tone: 'gray' };
      const weekday = WEEKDAY[when.getDay()];
      const todayStr = this._pickKey(hoursObj, weekday);
      if (!todayStr || /closed/i.test(todayStr)) {
        return { open: false, label: 'Closed today', tone: 'red' };
      }
      const ranges = this._parseRanges(todayStr);
      if (ranges.length === 0) {
        return { open: null, label: todayStr.split('·')[0].trim().slice(0, 32), tone: 'gray' };
      }
      const nowMin = when.getHours() * 60 + when.getMinutes();
      for (const r of ranges) {
        if (this._inRange(nowMin, r.start, r.end)) {
          const closeMin = r.end >= r.start ? r.end : r.end + 1440;
          const minsLeft = closeMin - (r.end >= r.start ? nowMin : (nowMin < r.end ? nowMin + 1440 : nowMin));
          const closesAt = this._fmt(r.end);
          if (minsLeft <= 30) return { open: true, label: `Closing ${closesAt}`, tone: 'orange', closesAt, minsLeft };
          return { open: true, label: `Until ${closesAt}`, tone: 'green', closesAt, minsLeft };
        }
      }
      const next = ranges.filter(r => r.start > nowMin).sort((a,b)=>a.start-b.start)[0];
      if (next) return { open: false, label: 'Opens ' + this._fmt(next.start), tone: 'gray', opensAt: this._fmt(next.start) };
      return { open: false, label: 'Closed', tone: 'red' };
    },
    _pickKey(h, weekday) {
      if (h.daily) return h.daily;
      if (h[weekday]) return h[weekday];
      const fallback = {
        mon: ['mon_fri','mon_thu','mon_sat'],
        tue: ['mon_fri','mon_thu','mon_sat'],
        wed: ['mon_fri','mon_thu','mon_sat'],
        thu: ['mon_fri','mon_thu','mon_sat'],
        fri: ['mon_fri','fri_sat','fri'],
        sat: ['sat_sun','fri_sat','sat'],
        sun: ['sat_sun','sun'],
      }[weekday] || [];
      for (const k of fallback) if (h[k]) return h[k];
      return null;
    },
    _parseRanges(str) {
      const re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*[–\-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi;
      const out = [];
      let m;
      while ((m = re.exec(str)) !== null) {
        out.push({
          start: this._to24(+m[1], +(m[2]||0), m[3]),
          end:   this._to24(+m[4], +(m[5]||0), m[6]),
        });
      }
      return out;
    },
    _to24(h, m, ampm) {
      let hh = h % 12;
      if (ampm.toLowerCase() === 'pm') hh += 12;
      return hh * 60 + m;
    },
    _inRange(now, start, end) {
      if (end > start) return now >= start && now < end;
      // crosses midnight
      return now >= start || now < end;
    },
    _fmt(min) {
      const h = Math.floor(min / 60), m = min % 60;
      const hh = ((h + 11) % 12) + 1;
      const ampm = h < 12 ? 'am' : 'pm';
      return `${hh}:${m.toString().padStart(2,'0')}${ampm}`;
    },
  };

  // ----- expose -------------------------------------------------------------
  global.ScottySwipes = { Store, Session, Offers, MealLog, MealPlan, Favorites, Goals, Claims, HealthScore, Allergens, Hours, KEYS };
})(window);
