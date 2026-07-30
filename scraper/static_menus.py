"""
Curated menu data for venues FoodPro doesn't expose: HUB Plaza franchises +
The Barn. Sourced from each chain's public nutrition info, rounded to typical
serving sizes for a college-customer order.

National-chain items (Panda, Habit, Subway) are cross-checked against each
chain's official published nutrition (verified June 2026). Concept/regional
vendors (Hibachi-San, Halal Shack, Scoops, Coffee Bean) remain educated
estimates rounded to a typical college order. The UI surfaces all of these as
"approximate" so users know the difference between scraped (FoodPro) and
curated data.

Each item shape matches what foodpro.MenuItem.as_dict() produces, plus an
optional `image` (URL) or `emoji` (renders as a styled cover in the card icon).
"""

HUB_VENDORS = [
    {
        "vendor": "Panda Express",
        "color": "#C8102E",
        "emoji": "🥡",
        "meal": "All Day",
        "items": [
            {"name": "Orange Chicken",         "kcal": 490, "protein_g": 25, "carbs_g": 51, "fat_g": 23, "dietary": [],              "emoji": "🍗"},
            {"name": "Beijing Beef",           "kcal": 480, "protein_g": 14, "carbs_g": 46, "fat_g": 27, "dietary": [],              "emoji": "🐄"},
            {"name": "Kung Pao Chicken",       "kcal": 290, "protein_g": 16, "carbs_g": 14, "fat_g": 19, "dietary": [],              "emoji": "🌶️"},
            {"name": "Broccoli Beef",          "kcal": 150, "protein_g":  9, "carbs_g": 13, "fat_g":  7, "dietary": [],              "emoji": "🥦"},
            {"name": "Fried Rice",             "kcal": 520, "protein_g": 11, "carbs_g": 85, "fat_g": 16, "dietary": ["vegetarian"],  "emoji": "🍚"},
            {"name": "Chow Mein",              "kcal": 510, "protein_g": 13, "carbs_g": 80, "fat_g": 20, "dietary": ["vegetarian"],  "emoji": "🍜"},
        ],
    },
    {
        "vendor": "Chronic Tacos",
        "color": "#E84B2A",
        "emoji": "🌮",
        "meal": "All Day",
        "items": [
            # Built from Chronic Tacos' official component nutrition (bases + proteins).
            {"name": "Carne Asada Burrito",    "kcal": 850, "protein_g": 46, "carbs_g": 101, "fat_g": 29, "dietary": [],                          "serving": "13\" tortilla, carne asada, rice, beans, cheese, pico", "emoji": "🌯"},
            {"name": "Chicken Quesadilla",     "kcal": 680, "protein_g": 49, "carbs_g": 45, "fat_g": 31, "dietary": [],                            "serving": "flour tortilla, pollo asado, double cheese",          "emoji": "🧀"},
            {"name": "Pollo Asado Tacos (3)",  "kcal": 520, "protein_g": 45, "carbs_g": 42, "fat_g": 13, "dietary": [],                            "serving": "3 corn tortillas, pollo asado, onion & cilantro",     "emoji": "🌮"},
            {"name": "Chips & Guac",           "kcal": 620, "protein_g":  9, "carbs_g": 56, "fat_g": 45, "dietary": ["vegan","vegetarian"],        "serving": "tortilla chips + guacamole",                          "emoji": "🥑"},
            {"name": "Veggie Bowl",            "kcal": 620, "protein_g": 16, "carbs_g": 85, "fat_g": 27, "dietary": ["vegan","vegetarian"],        "serving": "rice, beans, fajita veggies, lettuce, guac, pico",    "emoji": "🥗"},
            {"name": "Pescado Tacos (2)",      "kcal": 460, "protein_g": 24, "carbs_g": 44, "fat_g": 18, "dietary": [],                            "serving": "estimate — fish not in Chronic's published data",     "emoji": "🐟"},
        ],
    },
    {
        "vendor": "The Habit Burger Grill",
        "color": "#C8102E",
        "emoji": "🍔",
        "meal": "All Day",
        "items": [
            {"name": "Charburger",                 "kcal": 470, "protein_g": 26, "carbs_g": 41, "fat_g": 23, "dietary": [],                       "emoji": "🍔"},
            {"name": "Double Char w/ Cheese",      "kcal": 710, "protein_g": 43, "carbs_g": 43, "fat_g": 39, "dietary": [],                       "emoji": "🍔"},
            {"name": "Santa Barbara Char",         "kcal": 660, "protein_g": 39, "carbs_g": 42, "fat_g": 38, "dietary": [],                       "emoji": "🥑"},
            {"name": "Crispy Chicken Sandwich",    "kcal": 560, "protein_g": 28, "carbs_g": 52, "fat_g": 28, "dietary": [],                       "emoji": "🍗"},
            {"name": "Tempura Green Beans",        "kcal": 290, "protein_g":  5, "carbs_g": 32, "fat_g": 16, "dietary": ["vegetarian"],           "emoji": "🥒"},
            {"name": "Sweet Potato Fries",         "kcal": 375, "protein_g":  3, "carbs_g": 49, "fat_g": 18, "dietary": ["vegan","vegetarian"],   "emoji": "🍠"},
        ],
    },
    {
        "vendor": "The Halal Shack",
        "color": "#1A6B3F",
        "emoji": "🥙",
        "meal": "All Day",
        "items": [
            # Built from The Halal Shack's official component macros (rice/pita/chicken/white sauce).
            {"name": "Chicken Over Rice",      "kcal": 780, "protein_g": 36, "carbs_g": 50, "fat_g": 44, "dietary": ["halal"],                                  "serving": "seasoned basmati, grilled chicken, white sauce", "emoji": "🍛"},
            {"name": "Beef Gyro Pita",         "kcal": 740, "protein_g": 34, "carbs_g": 63, "fat_g": 40, "dietary": ["halal"],                                  "serving": "pita, beef gyro, white sauce, veg",              "emoji": "🥙"},
            {"name": "Falafel Pita",           "kcal": 680, "protein_g": 22, "carbs_g": 82, "fat_g": 26, "dietary": ["vegan","vegetarian","halal"],             "serving": "pita, falafel, tahini, veg",                     "emoji": "🧆"},
            {"name": "Chicken Salad Bowl",     "kcal": 430, "protein_g": 35, "carbs_g": 24, "fat_g": 22, "dietary": ["halal","gluten_free"],                    "serving": "lettuce, grilled chicken, white sauce",          "emoji": "🥗"},
            {"name": "Hummus & Pita",          "kcal": 520, "protein_g": 19, "carbs_g": 69, "fat_g": 20, "dietary": ["vegan","vegetarian","halal"],             "serving": "pita + hummus side",                             "emoji": "🫒"},
        ],
    },
    {
        "vendor": "Hibachi-San",
        "color": "#1A1A1A",
        "emoji": "🍱",
        "meal": "All Day",
        "items": [
            # Grilled teriyaki chicken portion is grounded (270 kcal / 36g protein); bowl adds rice + veg.
            {"name": "Chicken Teriyaki Bowl",  "kcal": 700, "protein_g": 44, "carbs_g": 96, "fat_g": 15, "dietary": [],                  "emoji": "🍱"},
            {"name": "Beef Teriyaki Bowl",     "kcal": 780, "protein_g": 45, "carbs_g": 88, "fat_g": 22, "dietary": [],                  "emoji": "🥩"},
            {"name": "Shrimp Tempura Bowl",    "kcal": 650, "protein_g": 28, "carbs_g": 92, "fat_g": 18, "dietary": [],                  "emoji": "🍤"},
            {"name": "Vegetable Tempura",      "kcal": 480, "protein_g":  8, "carbs_g": 64, "fat_g": 22, "dietary": ["vegetarian"],      "emoji": "🥕"},
            {"name": "Yaki Soba Noodles",      "kcal": 620, "protein_g": 16, "carbs_g": 86, "fat_g": 22, "dietary": ["vegetarian"],      "emoji": "🍜"},
        ],
    },
    {
        "vendor": "Subway",
        "color": "#008C15",
        "emoji": "🥪",
        "meal": "All Day",
        "items": [
            {"name": "Italian B.M.T. (6\")",         "kcal": 410, "protein_g": 20, "carbs_g": 46, "fat_g": 16,  "dietary": [],                             "emoji": "🥪"},
            {"name": "Turkey Breast (6\")",          "kcal": 280, "protein_g": 18, "carbs_g": 46, "fat_g":  3,  "dietary": [],                             "emoji": "🦃"},
            {"name": "Spicy Italian (6\")",          "kcal": 480, "protein_g": 20, "carbs_g": 40, "fat_g": 24,  "dietary": [],                             "emoji": "🌶️"},
            {"name": "Veggie Delite (6\")",          "kcal": 230, "protein_g":  8, "carbs_g": 44, "fat_g":  2.5,"dietary": ["vegetarian"],                 "emoji": "🥬"},
            {"name": "Chicken Bacon Ranch (6\")",    "kcal": 610, "protein_g": 36, "carbs_g": 45, "fat_g": 30,  "dietary": [],                             "emoji": "🥓"},
        ],
    },
    {
        "vendor": "Scoops",
        "color": "#F4B6CD",
        "emoji": "🍨",
        "meal": "Dessert",
        "items": [
            {"name": "Vanilla Bean",       "kcal": 270, "protein_g": 4, "carbs_g": 32, "fat_g": 14, "dietary": ["vegetarian","gluten_free"], "emoji": "🍦"},
            {"name": "Chocolate Fudge",    "kcal": 310, "protein_g": 5, "carbs_g": 38, "fat_g": 15, "dietary": ["vegetarian"],               "emoji": "🍫"},
            {"name": "Strawberry",         "kcal": 250, "protein_g": 4, "carbs_g": 32, "fat_g": 12, "dietary": ["vegetarian","gluten_free"], "emoji": "🍓"},
            {"name": "Mint Chip",          "kcal": 290, "protein_g": 4, "carbs_g": 32, "fat_g": 16, "dietary": ["vegetarian"],               "emoji": "🌿"},
            {"name": "Cookies & Cream",    "kcal": 320, "protein_g": 5, "carbs_g": 38, "fat_g": 17, "dietary": ["vegetarian"],               "emoji": "🍪"},
        ],
    },
    {
        "vendor": "The Coffee Bean & Tea Leaf",
        "color": "#3C2415",
        "emoji": "☕",
        "meal": "All Day",
        "items": [
            {"name": "Vanilla Latte (16oz)",     "kcal": 240, "protein_g": 11, "carbs_g": 38, "fat_g":  5, "dietary": ["vegetarian"],                       "emoji": "☕"},
            {"name": "Iced Mocha (16oz)",        "kcal": 290, "protein_g":  9, "carbs_g": 46, "fat_g":  8, "dietary": ["vegetarian"],                       "emoji": "🍫"},
            {"name": "Vanilla Ice Blended",      "kcal": 460, "protein_g":  6, "carbs_g": 78, "fat_g": 14, "dietary": ["vegetarian"],                       "emoji": "🥤"},
            {"name": "Cold Brew (16oz)",         "kcal":   5, "protein_g":  0, "carbs_g":  0, "fat_g":  0, "dietary": ["vegan","vegetarian","gluten_free"], "emoji": "🧊"},
            {"name": "Chai Tea Latte",           "kcal": 200, "protein_g":  6, "carbs_g": 32, "fat_g":  4, "dietary": ["vegetarian"],                       "emoji": "🍵"},
        ],
    },
]

# NOTE: The Barn is no longer curated here — it has a live FoodPro menu
# (locationNum 06) and is scraped like Glasgow/Savor, with real per-item
# nutrition from UCR's own labels. See FOODPRO_LOCATIONS in locations.py.


def _expand_item(item: dict, *, station: str, meal: str, location_id: str, location_name: str) -> dict:
    """Normalize a curated item dict to the same shape FoodPro items have."""
    return {
        "name": item["name"],
        "meal": item.get("meal", meal),
        "station": station,
        "dietary": item.get("dietary", []),
        "allergens": [],
        "label_url": None,
        "kcal": item.get("kcal"),
        "protein_g": item.get("protein_g"),
        "carbs_g": item.get("carbs_g"),
        "fat_g": item.get("fat_g"),
        "serving": item.get("serving", "1 serving"),
        "emoji": item.get("emoji"),
        "image": item.get("image"),
        "source": "curated",
    }


def hub_items() -> list[dict]:
    """Flatten all HUB vendor items into the FoodPro-style item shape."""
    items = []
    for vendor in HUB_VENDORS:
        for it in vendor["items"]:
            items.append(_expand_item(
                it,
                station=vendor["vendor"],
                meal=vendor["meal"],
                location_id="hub",
                location_name="HUB Plaza",
            ))
    return items


def vendor_lookup() -> dict[str, dict]:
    """For UI: map vendor name -> { color, emoji } so accordions can theme cards."""
    return {v["vendor"]: {"color": v["color"], "emoji": v["emoji"]} for v in HUB_VENDORS}
