// Shared state + utilities for ScottySwipes — Supabase-backed edition.
//
// Drop-in replacement for app.js that keeps the same window.ScottySwipes.* API
// surface, but data methods now hit Supabase (Postgres + RLS) instead of
// localStorage. The pure helpers (HealthScore, Allergens, Hours, estimate*)
// are unchanged from app.js.
//
// IMPORTANT — what changed for callers:
//   • Data methods are now ASYNC (return Promises). Call sites must `await`.
//       OLD:  const offers = Offers.active();
//       NEW:  const offers = await Offers.active();
//   • Auth is real OTP. Session.signIn(email) is replaced by
//       Session.signInRequest(email)  → emails/generates a code
//       Session.verify(email, code)   → verifies + starts the session
//   • Offers.claim(id, opts) goes through the claim_offer RPC, which atomically
//     marks the offer claimed AND creates the claim row. Claims.create(offer)
//     is kept as a thin wrapper over it.
//   • Goals.get() is SYNC and returns a cached snapshot (so HealthScore /
//     Allergens keep working). Call `await Goals.load()` once on page init to
//     populate that cache from the server; Goals.set()/reset() are async.
//
// Required <script> tags per page (before this file):
//   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//   <script>window.SUPABASE_ANON_KEY = '...';</script>   // or hardcode below
//   <script src="app.supabase.js"></script>

(function (global) {
  'use strict';

  // ----- config + client ----------------------------------------------------
  const SUPABASE_URL = 'https://mjxbyiiztgtlipxhcouv.supabase.co';
  // The anon key is a public, RLS-protected key — safe to ship client-side.
  // Set window.SUPABASE_ANON_KEY before this script, or paste it here.
  const SUPABASE_ANON_KEY = global.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1qeGJ5aWl6dGd0bGlweGhjb3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA2MjM5NjcsImV4cCI6MjA5NjE5OTk2N30.IrO0tSykTE-yM2YoH2i96M9omx2V2jSK-u_n3if62Cg';

  if (!global.supabase || typeof global.supabase.createClient !== 'function') {
    console.error('[ScottySwipes] Supabase JS client not loaded. Add the @supabase/supabase-js CDN <script> before app.supabase.js.');
  }
  const sb = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // ----- small helpers ------------------------------------------------------
  async function currentUid() {
    const { data } = await sb.auth.getUser();
    return data.user?.id ?? null;
  }
  function startOfTodayISO() {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }
  // Surface read errors but degrade gracefully to an empty result.
  function readOr(fallback, error, context) {
    if (error) { console.warn(`[ScottySwipes] ${context}:`, error.message); return fallback; }
    return null;
  }

  const OFFER_TTL_MS = 60 * 60 * 1000; // 1 hour per the PRD (mirrors active_offers view)

  // ----- legacy localStorage shim (kept for incidental UI prefs only) -------
  // No longer the source of truth — retained so any stray Store/KEYS reference
  // doesn't throw during migration.
  const KEYS = {
    session: 'ss.session', offers: 'ss.offers', log: 'ss.meallog',
    favorites: 'ss.favorites', plan: 'ss.mealplan', goals: 'ss.goals', claims: 'ss.claims',
  };
  const Store = {
    read(key, fallback = null) {
      try { const raw = localStorage.getItem(key); return raw == null ? fallback : (JSON.parse(raw) ?? fallback); }
      catch { return fallback; }
    },
    write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('Store.write failed:', e); } },
    clear() { Object.values(KEYS).forEach(k => localStorage.removeItem(k)); },
  };

  // ----- session (real OTP auth) --------------------------------------------
  const Session = {
    async user() { const { data } = await sb.auth.getUser(); return data.user ?? null; },
    async email() { return (await this.user())?.email ?? null; },
    // Step 1 of login: validate + send/generate the 6-digit code.
    signInRequest(email) {
      return sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    },
    // Step 2 of login: verify the code and establish the session.
    verify(email, code) {
      return sb.auth.verifyOtp({ email, token: code, type: 'email' });
    },
    signOut() { return sb.auth.signOut(); },
    async requireOrRedirect(loginUrl = 'login.html') {
      const { data } = await sb.auth.getSession();
      if (!data.session) { window.location.href = loginUrl; return false; }
      return true;
    },
  };

  // ----- offers (marketplace) ----------------------------------------------
  // DB column `user_name` maps to the front-end `user` field; `posted_at`
  // (timestamptz) is converted to epoch ms so msRemaining()/countdowns work
  // exactly as they did against localStorage.
  function mapOffer(row) {
    return {
      ...row,
      user: row.user_name,
      order: row.order_items,                          // front-end reads `o.order`
      posted_at: new Date(row.posted_at).getTime(),
    };
  }

  const Offers = {
    async active() {
      const { data, error } = await sb.from('active_offers').select('*');
      if (readOr([], error, 'Offers.active') !== null) return [];
      return (data || []).map(mapOffer);
    },
    async add(offer) {
      const uid = await currentUid();
      const row = {
        user_id: uid,
        kind: offer.kind || 'offer',
        type: offer.type,
        venue: offer.venue,
        location: offer.location,
        value: offer.value,
        price: offer.price,
        notes: offer.notes || '',
        payments: offer.payments || [],
        tags: offer.tags || ['Just Posted'],
        contact: offer.contact,
        user_name: offer.user,
        initials: offer.initials,
        order_items: offer.order || null,
        pickup: offer.pickup || null,
      };
      const { data, error } = await sb.from('offers').insert(row).select().single();
      if (error) throw new Error(`Offers.add failed: ${error.message}`);
      return mapOffer(data);
    },
    // Atomic claim via RPC: marks the offer + inserts the claim, returns claim.
    async claim(id, opts = {}) {
      const { data, error } = await sb.rpc('claim_offer', {
        p_offer_id: id,
        p_meetup_time: opts.meetup_time ?? null,
        p_message: opts.message ?? '',
      });
      if (error) throw new Error(`Offers.claim failed: ${error.message}`);
      return data;
    },
    msRemaining(offer) {
      return Math.max(0, OFFER_TTL_MS - (Date.now() - offer.posted_at));
    },
  };

  // ----- claims (post-claim meetup state) -----------------------------------
  const Claims = {
    async list() {
      const { data, error } = await sb.from('claims').select('*').order('created_at', { ascending: false });
      if (readOr([], error, 'Claims.list') !== null) return [];
      return data || [];
    },
    async get(id) {
      const { data, error } = await sb.from('claims').select('*').eq('id', id).maybeSingle();
      if (error) { console.warn('[ScottySwipes] Claims.get:', error.message); return null; }
      return data || null;
    },
    // Claim creation now flows through the RPC (atomic with the offer update).
    create(offer, opts = {}) {
      return Offers.claim(offer.id, opts);
    },
    async update(id, patch) {
      const { data, error } = await sb.from('claims')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', id).select().single();
      if (error) throw new Error(`Claims.update failed: ${error.message}`);
      return data;
    },
    markComplete(id) { return this.update(id, { status: 'met', met_at: new Date().toISOString() }); },
    cancel(id) { return this.update(id, { status: 'cancelled', cancelled_at: new Date().toISOString() }); },

    // Realtime push-on-claim: fires `handler(claimRow)` when someone claims one
    // of the current user's offers. Returns the channel (call .unsubscribe()).
    async onClaimToMyOffer(handler) {
      const uid = await currentUid();
      if (!uid) return null;
      const channel = sb.channel('claims-to-me')
        .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'claims', filter: `seller_id=eq.${uid}` },
          payload => handler(payload.new))
        .subscribe();
      return channel;
    },
  };

  // ----- nutrition estimators (unchanged from app.js) -----------------------
  // Calories aren't always in scraped data — estimate by station/dietary.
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

  // ----- meal log (tracker) -------------------------------------------------
  function mealKey(item) {
    return `${(item.location_id || '').toLowerCase()}::${(item.name || '').toLowerCase().trim()}`;
  }
  const MealLog = {
    async list() {
      const { data, error } = await sb.from('meal_logs').select('*').order('logged_at', { ascending: false });
      if (readOr([], error, 'MealLog.list') !== null) return [];
      return (data || []).map(r => ({ ...r, logged_at: new Date(r.logged_at).getTime() }));
    },
    async _today() {
      const { data, error } = await sb.from('meal_logs').select('*')
        .gte('logged_at', startOfTodayISO()).order('logged_at', { ascending: false });
      if (readOr([], error, 'MealLog._today') !== null) return [];
      return (data || []).map(r => ({ ...r, logged_at: new Date(r.logged_at).getTime() }));
    },
    async add(item) {
      const uid = await currentUid();
      const entry = {
        user_id: uid,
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
      };
      const { data, error } = await sb.from('meal_logs').insert(entry).select().single();
      if (error) throw new Error(`MealLog.add failed: ${error.message}`);
      return { ...data, logged_at: new Date(data.logged_at).getTime() };
    },
    async remove(id) {
      const { error } = await sb.from('meal_logs').delete().eq('id', id);
      if (error) throw new Error(`MealLog.remove failed: ${error.message}`);
    },
    async todayCountOf(item) {
      const k = mealKey(item);
      return (await this._today()).filter(i => mealKey(i) === k).length;
    },
    async removeAllToday(item) {
      const k = mealKey(item);
      const ids = (await this._today()).filter(i => mealKey(i) === k).map(i => i.id);
      if (ids.length === 0) return;
      const { error } = await sb.from('meal_logs').delete().in('id', ids);
      if (error) throw new Error(`MealLog.removeAllToday failed: ${error.message}`);
    },
    // Remove the SINGLE most-recent log of this item today (for "-1" button).
    async removeOneToday(item) {
      const k = mealKey(item);
      const match = (await this._today()).find(i => mealKey(i) === k); // newest first
      if (!match) return null;
      const { error } = await sb.from('meal_logs').delete().eq('id', match.id);
      if (error) throw new Error(`MealLog.removeOneToday failed: ${error.message}`);
      return match;
    },
    async clear() {
      const uid = await currentUid();
      if (!uid) return;
      const { error } = await sb.from('meal_logs').delete().eq('user_id', uid);
      if (error) throw new Error(`MealLog.clear failed: ${error.message}`);
    },
    async todayTotals() {
      const today = await this._today();
      const sum = (key) => today.reduce((s, i) => s + (Number(i[key]) || 0), 0);
      const round1 = (n) => Math.round(n * 10) / 10;
      return {
        count: today.length,
        kcal: Math.round(sum('kcal')),
        protein_g: round1(sum('protein_g')),
        carbs_g: round1(sum('carbs_g')),
        fat_g: round1(sum('fat_g')),
        items: today,
      };
    },
  };

  // ----- meal plan ----------------------------------------------------------
  const MealPlan = {
    async list() {
      const { data, error } = await sb.from('meal_plans').select('*').order('planned_at', { ascending: false });
      if (readOr([], error, 'MealPlan.list') !== null) return [];
      return (data || []).map(r => ({ ...r, planned_at: new Date(r.planned_at).getTime() }));
    },
    async today() {
      const { data, error } = await sb.from('meal_plans').select('*')
        .gte('planned_at', startOfTodayISO()).order('planned_at', { ascending: false });
      if (readOr([], error, 'MealPlan.today') !== null) return [];
      return (data || []).map(r => ({ ...r, planned_at: new Date(r.planned_at).getTime() }));
    },
    async add(item) {
      const uid = await currentUid();
      const entry = {
        user_id: uid,
        name: item.name,
        location_id: item.location_id || null,
        location_name: item.location_name || null,
        meal: item.meal || '',
        station: item.station || '',
        dietary: item.dietary || [],
        kcal: item.kcal ?? estimateKcal(item),
        protein_g: item.protein_g ?? estimateProtein(item),
      };
      const { data, error } = await sb.from('meal_plans').insert(entry).select().single();
      if (error) throw new Error(`MealPlan.add failed: ${error.message}`);
      return { ...data, planned_at: new Date(data.planned_at).getTime() };
    },
    async remove(id) {
      const { error } = await sb.from('meal_plans').delete().eq('id', id);
      if (error) throw new Error(`MealPlan.remove failed: ${error.message}`);
    },
    // Move a planned item into the actual log, then drop it from the plan.
    async markEaten(id) {
      const { data: planned, error } = await sb.from('meal_plans').select('*').eq('id', id).maybeSingle();
      if (error) throw new Error(`MealPlan.markEaten failed: ${error.message}`);
      if (!planned) return null;
      const logged = await MealLog.add(planned);
      await this.remove(id);
      return logged;
    },
    async todayTotals() {
      const items = await this.today();
      const round1 = (n) => Math.round(n * 10) / 10;
      return {
        count: items.length,
        kcal: Math.round(items.reduce((s, i) => s + (Number(i.kcal) || 0), 0)),
        protein_g: round1(items.reduce((s, i) => s + (Number(i.protein_g) || 0), 0)),
        items,
      };
    },
    async clear() {
      const uid = await currentUid();
      if (!uid) return;
      const { error } = await sb.from('meal_plans').delete().eq('user_id', uid);
      if (error) throw new Error(`MealPlan.clear failed: ${error.message}`);
    },
  };

  // ----- favorites ----------------------------------------------------------
  // fav_id is `${location_id}::${normalized_name}` (matches schema + app.js).
  function favoriteId(item) {
    return `${(item.location_id || '').toLowerCase()}::${(item.name || '').toLowerCase().trim()}`;
  }
  const Favorites = {
    async list() {
      const { data, error } = await sb.from('favorites').select('fav_id');
      if (readOr([], error, 'Favorites.list') !== null) return [];
      return (data || []).map(r => r.fav_id);
    },
    async has(item) {
      return (await this.list()).includes(favoriteId(item));
    },
    // Returns true if newly added, false if removed (matches app.js).
    async toggle(item) {
      const uid = await currentUid();
      const id = favoriteId(item);
      const already = (await this.list()).includes(id);
      if (already) {
        const { error } = await sb.from('favorites').delete().eq('user_id', uid).eq('fav_id', id);
        if (error) throw new Error(`Favorites.toggle(remove) failed: ${error.message}`);
        return false;
      }
      const { error } = await sb.from('favorites').insert({ user_id: uid, fav_id: id });
      if (error) throw new Error(`Favorites.toggle(add) failed: ${error.message}`);
      return true;
    },
    async count() { return (await this.list()).length; },
    async clear() {
      const uid = await currentUid();
      if (!uid) return;
      const { error } = await sb.from('favorites').delete().eq('user_id', uid);
      if (error) throw new Error(`Favorites.clear failed: ${error.message}`);
    },
    // Given loaded menu locations for a date, return favorited items on the menu.
    async onMenu(locationsForDate) {
      const favs = new Set(await this.list());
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

  // ----- goals --------------------------------------------------------------
  // get() stays SYNC against a cache so HealthScore/Allergens defaults work.
  // Call `await Goals.load()` once on page init to fill the cache.
  const DEFAULT_GOALS = Object.freeze({
    kcal: 2200, protein_g: 140, carbs_g: 260, fat_g: 70, water_glasses: 8,
    body_goal: 'maintain', avoid_allergens: [], dietary_pref: null, customized: false,
  });
  let _goalsCache = { ...DEFAULT_GOALS };

  function clampGoals(g) {
    const merged = { ...DEFAULT_GOALS, ...g };
    merged.kcal          = Math.max(800, Math.min(8000, Number(merged.kcal) || DEFAULT_GOALS.kcal));
    merged.protein_g     = Math.max(20,  Math.min(500,  Number(merged.protein_g) || DEFAULT_GOALS.protein_g));
    merged.carbs_g       = Math.max(20,  Math.min(800,  Number(merged.carbs_g) || DEFAULT_GOALS.carbs_g));
    merged.fat_g         = Math.max(10,  Math.min(300,  Number(merged.fat_g) || DEFAULT_GOALS.fat_g));
    merged.water_glasses = Math.max(1,   Math.min(20,   Number(merged.water_glasses) || DEFAULT_GOALS.water_glasses));
    if (!['cut', 'maintain', 'bulk'].includes(merged.body_goal)) merged.body_goal = 'maintain';
    if (!Array.isArray(merged.avoid_allergens)) merged.avoid_allergens = [];
    return merged;
  }

  const Goals = {
    get() { return { ...DEFAULT_GOALS, ..._goalsCache }; },          // sync snapshot
    async load() {
      const uid = await currentUid();
      if (!uid) { _goalsCache = { ...DEFAULT_GOALS }; return this.get(); }
      const { data, error } = await sb.from('goals').select('*').eq('user_id', uid).maybeSingle();
      if (error) { console.warn('[ScottySwipes] Goals.load:', error.message); return this.get(); }
      if (data) {
        const { user_id, updated_at, ...rest } = data;
        _goalsCache = { ...DEFAULT_GOALS, ...rest };
      } else {
        _goalsCache = { ...DEFAULT_GOALS };
      }
      return this.get();
    },
    async set(partial) {
      const uid = await currentUid();
      if (!uid) throw new Error('Goals.set: not authenticated');
      const merged = clampGoals({ ..._goalsCache, ...partial });
      merged.customized = true;
      const row = { user_id: uid, ...merged, updated_at: new Date().toISOString() };
      const { data, error } = await sb.from('goals').upsert(row, { onConflict: 'user_id' }).select().single();
      if (error) throw new Error(`Goals.set failed: ${error.message}`);
      const { user_id, updated_at, ...rest } = data;
      _goalsCache = { ...DEFAULT_GOALS, ...rest };
      return this.get();
    },
    async reset() {
      const uid = await currentUid();
      if (uid) await sb.from('goals').delete().eq('user_id', uid);
      _goalsCache = { ...DEFAULT_GOALS };
      return this.get();
    },
    DEFAULTS: DEFAULT_GOALS,
  };

  // ----- Health score (unchanged from app.js) -------------------------------
  const HealthScore = {
    compute(item, goals = Goals.get()) {
      if (!item || item.kcal == null) return null;
      const kcal    = +item.kcal;
      const protein = +item.protein_g || 0;
      const sodium  = +item.sodium_mg || 0;
      const fiber   = +item.fiber_g || 0;
      const sugars  = +item.sugars_g || 0;
      const fat     = +item.fat_g || 0;
      const satFat  = +item.saturated_fat_g || 0;

      const proteinDensity = kcal > 0 ? (protein / kcal) * 100 : 0;
      const fiberPerKcal   = kcal > 0 ? (fiber / kcal) * 1000 : 0;
      const sodiumPerKcal  = kcal > 0 ? (sodium / kcal) : 0;
      const sugarPerKcal   = kcal > 0 ? (sugars / kcal) * 100 : 0;

      const w = WEIGHTS[goals.body_goal] || WEIGHTS.maintain;

      const proteinScore = Math.min(1, proteinDensity / 6);
      const fiberScore   = Math.min(1, fiberPerKcal / 4);
      const sodiumScore  = Math.max(0, 1 - sodiumPerKcal / 2);
      const sugarScore   = Math.max(0, 1 - sugarPerKcal / 6);
      const satFatScore  = Math.max(0, 1 - (satFat / Math.max(fat, 1)));

      const idealKcal = { cut: 350, maintain: 500, bulk: 700 }[goals.body_goal] || 500;
      const kcalDiff = Math.abs(kcal - idealKcal) / idealKcal;
      const calScore = Math.max(0, 1 - kcalDiff * 0.5);

      const raw =
        w.protein * proteinScore + w.fiber * fiberScore + w.sodium * sodiumScore +
        w.sugar * sugarScore + w.satfat * satFatScore + w.calorie * calScore;

      return Math.max(1, Math.min(99, Math.round(raw * 100)));
    },
    badgeFor(score) {
      if (score == null) return { tone: 'gray', label: '—', text: 'No data' };
      if (score >= 80)   return { tone: 'green', label: score, text: 'Great pick' };
      if (score >= 60)   return { tone: 'yellow', label: score, text: 'Decent' };
      if (score >= 40)   return { tone: 'orange', label: score, text: 'Okay' };
      return                    { tone: 'red', label: score, text: 'Heavy' };
    },
  };
  const WEIGHTS = {
    cut:      { protein: 0.30, calorie: 0.30, sodium: 0.15, sugar: 0.10, fiber: 0.10, satfat: 0.05 },
    maintain: { protein: 0.25, calorie: 0.20, sodium: 0.15, sugar: 0.15, fiber: 0.15, satfat: 0.10 },
    bulk:     { protein: 0.40, calorie: 0.10, sodium: 0.10, sugar: 0.10, fiber: 0.20, satfat: 0.10 },
  };

  // ----- allergens / dietary preference (unchanged from app.js) -------------
  const ALLERGEN_LABEL = {
    milk: 'Milk', eggs: 'Eggs', fish: 'Fish', shellfish: 'Shellfish',
    tree_nuts: 'Tree Nuts', peanuts: 'Peanuts', wheat: 'Wheat',
    soybeans: 'Soybeans', sesame: 'Sesame',
  };
  const Allergens = {
    LABELS: ALLERGEN_LABEL,
    conflicts(item, goals = Goals.get()) {
      const avoid = new Set(goals.avoid_allergens || []);
      return (item.allergens || []).filter(a => avoid.has(a));
    },
    violatesPref(item, goals = Goals.get()) {
      const pref = goals.dietary_pref;
      if (!pref) return false;
      const has = (tag) => (item.dietary || []).includes(tag);
      if (pref === 'vegan')       return !has('vegan');
      if (pref === 'vegetarian')  return !has('vegan') && !has('vegetarian');
      if (pref === 'gluten_free') return !has('gluten_free');
      if (pref === 'halal')       return !has('halal');
      return false;
    },
    isSafe(item, goals) {
      return this.conflicts(item, goals).length === 0 && !this.violatesPref(item, goals);
    },
  };

  // ----- menus (served from Supabase instead of static file) ----------------
  // Returns the full MENU_DATA object (same shape the scraper writes to
  // data/menus-data.js): { generated_at, available_dates, locations: [...] }.
  const Menus = {
    async current() {
      const { data, error } = await sb.from('menus').select('payload').eq('id', 'current').maybeSingle();
      if (error) { console.warn('[ScottySwipes] Menus.current:', error.message); return null; }
      return data?.payload || null;
    },
  };

  // ----- corrections ("report wrong" crowd-sourced data quality) ------------
  // Backed by supabase/item_corrections.sql. RLS lets a student read/write only
  // their OWN flags; the cross-user consensus comes back through two SECURITY
  // DEFINER RPCs so nobody can enumerate who flagged what.
  const CORRECTION_FIELDS = Object.freeze([
    'kcal', 'protein_g', 'carbs_g', 'fat_g', 'sodium_mg', 'fiber_g', 'sugars_g',
    'saturated_fat_g', 'name', 'dietary', 'allergens', 'serving', 'other',
  ]);
  const CORRECTION_FIELD_LABEL = Object.freeze({
    kcal: 'Calories', protein_g: 'Protein', carbs_g: 'Carbs', fat_g: 'Fat',
    sodium_mg: 'Sodium', fiber_g: 'Fiber', sugars_g: 'Sugars',
    saturated_fat_g: 'Saturated fat', name: 'Item name', dietary: 'Dietary tags',
    allergens: 'Allergens', serving: 'Serving size', other: 'Something else',
  });

  const Corrections = {
    FIELDS: CORRECTION_FIELDS,
    LABELS: CORRECTION_FIELD_LABEL,

    // This user's own flags for one item (used to pre-fill / show "you flagged").
    async mine(item) {
      const { data, error } = await sb.from('item_corrections')
        .select('*')
        .eq('location_id', item.location_id || '')
        .eq('item_name', item.name || '');
      if (readOr([], error, 'Corrections.mine') !== null) return [];
      return data || [];
    },

    // Every flag this user has filed, as a Set of `${location_id}::${lower(name)}`
    // keys — one query (RLS scopes it to them) to light up "you flagged" chips.
    async mineAll() {
      const { data, error } = await sb.from('item_corrections').select('location_id,item_name');
      if (readOr([], error, 'Corrections.mineAll') !== null) return new Set();
      return new Set((data || []).map(r =>
        `${(r.location_id || '').toLowerCase()}::${(r.item_name || '').toLowerCase().trim()}`));
    },

    // Upsert on (user, location, item, field) so refining a flag never spams
    // duplicates — matches the unique key in the migration.
    async report({ item, field, original_value = null, suggested_value = null, note = '' }) {
      const uid = await currentUid();
      if (!uid) throw new Error('Corrections.report: not authenticated');
      if (!CORRECTION_FIELDS.includes(field)) throw new Error(`Corrections.report: unknown field "${field}"`);
      if (!item?.location_id || !item?.name) throw new Error('Corrections.report: item needs location_id and name');
      const row = {
        user_id: uid,
        location_id: item.location_id,
        item_name: item.name,
        field,
        original_value: original_value == null ? null : String(original_value),
        suggested_value: suggested_value == null || suggested_value === '' ? null : String(suggested_value),
        note: (note || '').slice(0, 500),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await sb.from('item_corrections')
        .upsert(row, { onConflict: 'user_id,location_id,item_name,field' })
        .select().single();
      if (error) throw new Error(`Corrections.report failed: ${error.message}`);
      return data;
    },

    // Withdraw this user's flag on one field.
    async withdraw(item, field) {
      const uid = await currentUid();
      if (!uid) return false;
      const { error } = await sb.from('item_corrections').delete()
        .eq('user_id', uid).eq('location_id', item.location_id || '')
        .eq('item_name', item.name || '').eq('field', field);
      if (error) throw new Error(`Corrections.withdraw failed: ${error.message}`);
      return true;
    },

    // Per-field consensus for ONE item: [{ field, flag_count, suggested_value, original_value }]
    async stats(item) {
      const { data, error } = await sb.rpc('item_correction_stats', {
        p_location_id: item.location_id || '',
        p_item_name: item.name || '',
      });
      if (readOr([], error, 'Corrections.stats') !== null) return [];
      return data || [];
    },

    // One round-trip for a whole page: Map of `${location_id}::${lower(name)}`
    // -> { flag_count, top_field }. Keyed the same way favorites/logs are.
    async summary(locationIds) {
      const ids = (locationIds || []).filter(Boolean);
      if (!ids.length) return new Map();
      const { data, error } = await sb.rpc('item_correction_summary', { p_location_ids: ids });
      if (readOr([], error, 'Corrections.summary') !== null) return new Map();
      const map = new Map();
      for (const r of data || []) {
        map.set(`${(r.location_id || '').toLowerCase()}::${(r.item_name || '').toLowerCase().trim()}`,
                { flag_count: Number(r.flag_count) || 0, top_field: r.top_field });
      }
      return map;
    },
  };

  // ----- hours / open-closed logic (unchanged from app.js) ------------------
  const WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const Hours = {
    status(hoursObj, when = new Date()) {
      if (!hoursObj) return { open: null, label: 'Hours unknown', tone: 'gray' };
      const weekday = WEEKDAY[when.getDay()];
      const todayStr = this._pickKey(hoursObj, weekday);
      if (!todayStr || /closed/i.test(todayStr)) return { open: false, label: 'Closed today', tone: 'red' };
      const ranges = this._parseRanges(todayStr);
      if (ranges.length === 0) return { open: null, label: todayStr.split('·')[0].trim().slice(0, 32), tone: 'gray' };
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
      const next = ranges.filter(r => r.start > nowMin).sort((a, b) => a.start - b.start)[0];
      if (next) return { open: false, label: 'Opens ' + this._fmt(next.start), tone: 'gray', opensAt: this._fmt(next.start) };
      return { open: false, label: 'Closed', tone: 'red' };
    },
    _pickKey(h, weekday) {
      if (h.daily) return h.daily;
      if (h[weekday]) return h[weekday];
      const fallback = {
        mon: ['mon_fri', 'mon_thu', 'mon_sat'], tue: ['mon_fri', 'mon_thu', 'mon_sat'],
        wed: ['mon_fri', 'mon_thu', 'mon_sat'], thu: ['mon_fri', 'mon_thu', 'mon_sat'],
        fri: ['mon_fri', 'fri_sat', 'fri'], sat: ['sat_sun', 'fri_sat', 'sat'], sun: ['sat_sun', 'sun'],
      }[weekday] || [];
      for (const k of fallback) if (h[k]) return h[k];
      return null;
    },
    _parseRanges(str) {
      const re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*[–\-]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi;
      const out = []; let m;
      while ((m = re.exec(str)) !== null) {
        out.push({ start: this._to24(+m[1], +(m[2] || 0), m[3]), end: this._to24(+m[4], +(m[5] || 0), m[6]) });
      }
      return out;
    },
    _to24(h, m, ampm) { let hh = h % 12; if (ampm.toLowerCase() === 'pm') hh += 12; return hh * 60 + m; },
    _inRange(now, start, end) { return end > start ? (now >= start && now < end) : (now >= start || now < end); },
    _fmt(min) {
      const h = Math.floor(min / 60), m = min % 60;
      const hh = ((h + 11) % 12) + 1; const ampm = h < 12 ? 'am' : 'pm';
      return `${hh}:${m.toString().padStart(2, '0')}${ampm}`;
    },
  };

  // ----- expose -------------------------------------------------------------
  global.ScottySwipes = {
    sb, Session, Offers, Claims, MealLog, MealPlan, Favorites, Goals, Menus,
    HealthScore, Allergens, Corrections, Hours, Store, KEYS,
  };
})(window);
