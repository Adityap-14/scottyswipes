# ScottySwipes Menu Scraper

Pulls live UCR dining menus from FoodPro and writes them to `../data/menus.json`
(and a matching `menus-data.js` that the frontend loads directly).

## Sources

| Location | Source | Notes |
|---|---|---|
| Glasgow | `foodpro.ucr.edu/foodpro/shortmenu.asp?locationNum=03` | live menu, dietary + allergen tags |
| Lothian | `foodpro.ucr.edu/foodpro/shortmenu.asp?locationNum=02` | live; empty when closed |
| Savor   | `foodpro.ucr.edu/foodpro/shortmenu.aspx?locationNum=25` | live (note: `.aspx` not `.asp`) |
| Noods   | `dining.ucr.edu` PDF | PDF only — not parsed, link surfaced in UI |
| Scotty's | `dining.ucr.edu` PDF | PDF only — link surfaced in UI |
| HUB Plaza | `dining.ucr.edu/campus-dining/hub-plaza-dining` | 8 franchise vendors; menus on chronictacos.com, pandaexpress.com, etc. |

## Run

```bash
pip install -r requirements.txt
python scrape.py
```

Outputs:
- `../data/menus.json` — canonical JSON, machine-readable
- `../data/menus-data.js` — `window.MENU_DATA = {...}` so the static frontend works over `file://`

## Output schema

```json
{
  "generated_at": "2026-05-26T02:45:55+00:00",
  "locations": [
    {
      "id": "glasgow",
      "name": "Glasgow",
      "subtitle": "Residential Restaurant",
      "payment": ["meal_swipe", "guest_swipe"],
      "border": "blue",
      "source": "foodpro",
      "menu_url": "https://foodpro.ucr.edu/...",
      "date": "05/25/2026",
      "error": null,
      "items": [
        {
          "name": "Halal Grilled Chicken",
          "meal": "Lunch",
          "station": "Three-Sixty Grill",
          "dietary": ["gluten_free"],
          "allergens": [],
          "label_url": "label.aspx?..."
        }
      ]
    }
  ]
}
```

`dietary` ⊆ `{vegan, vegetarian, gluten_free, halal}` — things the diner WANTS.
`allergens` ⊆ `{milk, eggs, fish, shellfish, tree_nuts, peanuts, wheat, soybeans, sesame}` — things to AVOID.

## How the parser works

FoodPro's `shortmenu.asp[x]` is a flat document — meal headers, station headers,
and item rows appear in order. The parser walks the DOM, carrying the current
meal/station as state, and emits one `MenuItem` per `tr.shortmenuItemRow`.

Key DOM selectors (verified against live HTML):
- `.shortmenumeals` → meal period (Lunch, Dinner, Brunch...)
- `.shortmenucats`  → station ("-- Wok Kitchen --")
- `.shortmenuItemRow` → one menu item
  - `.shortmenurecipes a` → item name + link to nutrition label
  - `img.menuIcon[alt]` → dietary/allergen tag

## Limitations

- **Today's menu only.** FoodPro supports date navigation via a `dtdate` param;
  the scraper currently grabs whatever the default landing shows.
- **No nutrition.** Calories/macros live on per-item `label.aspx` pages — one extra
  fetch per item, ~90 fetches per location. Add a second pass if you need macros.
- **PDF locations not parsed.** Noods, Scotty's, The Stable publish PDF-only menus.
  The UI surfaces the PDF link instead.
- **HUB vendors not scraped.** Chronic Tacos, Panda Express, Habit, etc. publish
  menus on their corporate sites. Not legally scrapeable; the UI links out.
- **No JS rendering.** Pure requests + bs4. Works because FoodPro is server-rendered.

## Refreshing on a schedule

```bash
# crontab — every weekday at 7am
0 7 * * 1-5 cd /path/to/scottyswipes && python scraper/scrape.py
```

Or GitHub Actions: see `.github/workflows/refresh-menus.yml` (not included — add if deploying).
