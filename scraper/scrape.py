"""
Scrape entry point for ScottySwipes.

Usage:
  python scraper/scrape.py                # today only, no macros (fast: ~5s)
  python scraper/scrape.py --days 7       # today + 6 future days
  python scraper/scrape.py --macros       # also pull nutrition for each item (slower)
  python scraper/scrape.py --days 3 --macros

Writes:
  data/menus.json       canonical JSON
  data/menus-data.js    window.MENU_DATA = ...; for the static frontend

Output schema (date-keyed once --days > 1):
  locations[].menus = { "YYYY-MM-DD": { "date_display": "Mon May 26", "items": [...] } }
  locations[].items                      (alias for today, kept for compatibility)
"""

from __future__ import annotations
import argparse
import concurrent.futures
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

from foodpro import fetch_location
from locations import FOODPRO_LOCATIONS, STATIC_LOCATIONS, foodpro_url, FOODPRO_BASE
from nutrition import fetch as fetch_nutrition
from static_menus import hub_items, vendor_lookup


CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / ".nutrition-cache.json"


# ----- nutrition cache ------------------------------------------------------
def load_cache() -> dict:
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}

def save_cache(cache: dict) -> None:
    CACHE_PATH.parent.mkdir(exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache, indent=2), encoding="utf-8")


def cache_key(label_url: str | None) -> str | None:
    """Use the RecNumAndPort as the cache key — same recipe = same nutrition."""
    if not label_url:
        return None
    import re
    m = re.search(r"RecNumAndPort=([\d*]+)", label_url)
    return m.group(1) if m else None


# ----- per-day URL builder --------------------------------------------------
def foodpro_url_for_date(loc: dict, date: datetime | None = None) -> str:
    """Like foodpro_url() but with a specific dtdate so we can fetch other days."""
    params = {
        "sName": "University of California, Riverside Dining Services",
        "locationNum": loc["location_num"],
        "locationName": loc["name"],
        "naFlag": "1",
    }
    if date is not None:
        params["dtdate"] = date.strftime("%m/%d/%Y")
    return f"{FOODPRO_BASE}/shortmenu.{loc['ext']}?{urlencode(params)}"


# ----- main scrape ----------------------------------------------------------
def build_payload(*, days: int, with_macros: bool) -> dict:
    today = datetime.now()
    target_dates = [today + timedelta(days=i) for i in range(days)]
    locations = []

    cache = load_cache() if with_macros else {}
    nutrition_misses = 0

    for loc in FOODPRO_LOCATIONS:
        menus_by_date = {}
        first_items = []  # populated from today

        for d_offset, d in enumerate(target_dates):
            date_key = d.strftime("%Y-%m-%d")
            date_display = d.strftime("%a %b %-d") if sys.platform != "win32" else d.strftime("%a %b %#d")
            url = foodpro_url_for_date(loc, d if days > 1 else None)
            print(f"[fetch] {loc['name'][:25]:25s} {date_key}  -> ...locationNum={loc['location_num']}", flush=True)
            menu = fetch_location(url, loc["id"], loc["name"])
            if menu.error:
                print(f"  ! {menu.error}", flush=True)
            else:
                print(f"  ok {len(menu.items)} items", flush=True)

            items_payload = [i.as_dict() for i in menu.items]
            menus_by_date[date_key] = {
                "date": date_key,
                "date_display": date_display,
                "items": items_payload,
                "error": menu.error,
            }
            if d_offset == 0:
                first_items = items_payload
            time.sleep(0.6)  # be polite to foodpro

        loc_payload = {
            "id": loc["id"],
            "name": loc["name"],
            "subtitle": loc["subtitle"],
            "payment": loc["payment"],
            "border": loc["border"],
            "hours": loc.get("hours"),
            "source": "foodpro",
            "menu_url": foodpro_url(loc),
            "date": list(menus_by_date.keys())[0] if menus_by_date else None,
            "menus_by_date": menus_by_date,
            # Backward compat: items = today's items
            "items": first_items,
            "error": menus_by_date.get(list(menus_by_date.keys())[0], {}).get("error") if menus_by_date else None,
        }
        locations.append(loc_payload)

    # Nutrition pass — runs over the union of all (date, item) pairs we got.
    if with_macros:
        all_items = []
        for loc in locations:
            if loc["source"] != "foodpro":
                continue
            for date_key, day in loc["menus_by_date"].items():
                for item in day["items"]:
                    if not item.get("label_url"):
                        continue
                    key = cache_key(item["label_url"])
                    if not key:
                        continue
                    item["_cache_key"] = key
                    if key in cache:
                        item.update(cache[key])
                    else:
                        all_items.append((key, item))

        to_fetch = [(k, it) for k, it in all_items if k not in cache]
        # Deduplicate by cache_key — same recipe may appear in multiple days/meals
        seen, uniq = set(), []
        for k, it in to_fetch:
            if k in seen: continue
            seen.add(k); uniq.append((k, it))
        print(f"\n[macros] {len(uniq)} unique items to fetch ({len(cache)} cached)\n", flush=True)

        def fetch_one(arg):
            key, item = arg
            url = item["label_url"]
            if not url.startswith("http"):
                url = f"{FOODPRO_BASE}/{url}"
            return key, fetch_nutrition(url)

        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
            for i, (key, nut) in enumerate(ex.map(fetch_one, uniq), 1):
                if nut is None:
                    nutrition_misses += 1
                    if i % 25 == 0: print(f"  [macros] {i}/{len(uniq)} (last: miss)", flush=True)
                    continue
                cache[key] = nut.as_dict()
                if i % 25 == 0:
                    print(f"  [macros] {i}/{len(uniq)} ok (last: {nut.kcal} kcal)", flush=True)

        # Apply cache values to every item in payload now
        for loc in locations:
            if loc["source"] != "foodpro": continue
            for day in loc["menus_by_date"].values():
                for item in day["items"]:
                    k = item.pop("_cache_key", None) or cache_key(item.get("label_url"))
                    if k and k in cache:
                        item.update(cache[k])
            # Mirror onto today's items too (since "items" is a sibling, not a reference)
            for item in loc["items"]:
                k = cache_key(item.get("label_url"))
                if k and k in cache:
                    item.update(cache[k])

        save_cache(cache)
        print(f"\n[macros] done — {len(uniq) - nutrition_misses}/{len(uniq)} succeeded, {nutrition_misses} misses\n", flush=True)

    # Static locations: HUB Plaza + The Barn get curated item data injected;
    # everything else stays as external/PDF link cards.
    # The Barn now scrapes live from FoodPro (locationNum 06); only HUB Plaza
    # franchises still need curated data.
    static_item_overrides = {
        "hub":  hub_items(),
    }
    today_key = target_dates[0].strftime("%Y-%m-%d")
    for loc in STATIC_LOCATIONS:
        items = static_item_overrides.get(loc["id"], [])
        if items:
            print(f"[curated] {loc['name']}: {len(items)} items", flush=True)
        else:
            print(f"[static]  {loc['name']}", flush=True)
        # If we have items, mirror the FoodPro structure so the frontend can
        # render them in the same accordion + meal grouping flow.
        menus_by_date = {}
        if items:
            menus_by_date[today_key] = {
                "date": today_key,
                "date_display": target_dates[0].strftime("%a %b %#d") if sys.platform == "win32" else target_dates[0].strftime("%a %b %-d"),
                "items": items,
                "error": None,
            }
        locations.append({
            **loc,
            "source": "curated" if items else loc.get("menu_format", "external"),
            "items": items,
            "menus_by_date": menus_by_date,
            "date": today_key if items else None,
            "error": None,
            "vendor_theme": vendor_lookup() if loc["id"] == "hub" else None,
        })

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "available_dates": [d.strftime("%Y-%m-%d") for d in target_dates],
        "locations": locations,
    }


def push_to_supabase(payload: dict) -> None:
    """Upsert the full menu payload into the public.menus single-row snapshot.

    Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment. The
    service-role key bypasses RLS (writes are owner-only), so keep it server-side
    — never ship it to the browser.
    """
    import os
    import requests

    # Load scraper/.env (gitignored) if present, without adding a dependency.
    # Shell-set env vars always win over the file.
    env_path = Path(__file__).resolve().parent / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, _, v = line.partition("=")
            os.environ.setdefault(k.strip(), v.strip())

    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise SystemExit(
            "--supabase needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars.\n"
            "  PowerShell:  $env:SUPABASE_URL='https://<ref>.supabase.co'; "
            "$env:SUPABASE_SERVICE_ROLE_KEY='<service-role-key>'"
        )

    endpoint = f"{url.rstrip('/')}/rest/v1/menus"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        # merge-duplicates = upsert on the primary key (id='current')
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    body = {"id": "current", "payload": payload, "scraped_at": payload.get("generated_at")}
    resp = requests.post(endpoint, headers=headers, json=body, timeout=30)
    if not resp.ok:
        raise SystemExit(f"Supabase upsert failed [{resp.status_code}]: {resp.text}")
    print("pushed menu snapshot to Supabase (public.menus id=current)")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Scrape UCR FoodPro menus.")
    parser.add_argument("--days", type=int, default=1, help="Number of days to fetch starting today (default: 1)")
    parser.add_argument("--macros", action="store_true", help="Also fetch per-item nutrition (slower)")
    parser.add_argument("--supabase", action="store_true", help="Also upsert the payload into the Supabase menus table")
    args = parser.parse_args(argv)

    root = Path(__file__).resolve().parent.parent
    out_dir = root / "data"
    out_dir.mkdir(exist_ok=True)

    t0 = time.time()
    payload = build_payload(days=args.days, with_macros=args.macros)
    elapsed = time.time() - t0

    total_items = sum(
        sum(len(d["items"]) for d in loc.get("menus_by_date", {}).values())
        for loc in payload["locations"]
    ) or sum(len(loc.get("items") or []) for loc in payload["locations"])

    (out_dir / "menus.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    (out_dir / "menus-data.js").write_text(
        "// AUTO-GENERATED by scraper/scrape.py — do not edit by hand.\n"
        f"window.MENU_DATA = {json.dumps(payload, indent=2)};\n",
        encoding="utf-8",
    )

    print()
    print(f"wrote data/menus.json  ({total_items} items, {args.days} day(s), macros={args.macros})")

    if args.supabase:
        push_to_supabase(payload)

    print(f"elapsed: {elapsed:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
