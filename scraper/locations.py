"""
Locations the scraper knows about.

FoodPro locations are scraped from foodpro.ucr.edu (live menus, dietary tags).
Static locations have metadata only — their menus live on third-party sites
(chronictacos.com, pandaexpress.com, etc.) or PDFs we don't parse.

locationNum and the .asp/.aspx extension were discovered by sweeping
foodpro.ucr.edu and matching DOM structure. Source-of-truth for hours is
dining.ucr.edu/dining-hours (Spring Quarter 2026 snapshot).
"""

FOODPRO_BASE = "https://foodpro.ucr.edu/foodpro"


# ----------------------------------------------------------------------------
# Locations with live menus in FoodPro
# ----------------------------------------------------------------------------
FOODPRO_LOCATIONS = [
    {
        "id": "glasgow",
        "name": "Glasgow",
        "subtitle": "Residential Restaurant",
        "location_num": "03",
        "ext": "asp",
        "payment": ["meal_swipe", "guest_swipe"],
        "border": "blue",
        "hours": {
            "mon_fri": "Breakfast 7:30am–10:30am · Lunch 10:30am–2:30pm · Dinner 5:00pm–9:00pm",
            "sat_sun": "Brunch 10:00am–2:30pm · Dinner 5:00pm–9:00pm",
        },
    },
    {
        "id": "lothian",
        "name": "Lothian Residential Restaurant",
        "subtitle": "Residential Restaurant",
        "location_num": "02",
        "ext": "asp",
        "payment": ["meal_swipe", "guest_swipe"],
        "border": "blue",
        "hours": {
            "mon_fri": "Lunch 11:00am–2:30pm · Dinner 5:00pm–10:00pm",
            "sat_sun": "Closed",
        },
    },
    {
        "id": "noods",
        "name": "Noods: The Noodle Bar",
        "subtitle": "Asian Noodle Concepts · Glen Mor",
        "location_num": "05",
        "ext": "asp",
        "payment": ["guest_swipe", "dining_dollars"],
        "border": "gold",
        "hours": {
            "mon_thu": "5:00pm–12:00am",
            "fri_sat": "Closed",
            "sun": "5:00pm–12:00am",
        },
    },
    {
        "id": "stable",
        "name": "The Stable",
        "subtitle": "Barn Stable Kitchen",
        "location_num": "19",
        "ext": "asp",
        "payment": ["dining_dollars"],
        "border": "blue",
        "hours": {
            "mon_fri": "11:00am–8:00pm",
            "sat_sun": "Closed",
        },
    },
    {
        "id": "savor",
        "name": "Savor",
        "subtitle": "Build-Your-Own Concepts · Glen Mor",
        "location_num": "25",
        "ext": "aspx",
        "payment": ["meal_swipe", "guest_swipe", "dining_dollars"],
        "border": "gold",
        "hours": {
            "mon_thu": "12:00pm–10:00pm",
            "fri": "12:00pm–5:00pm",
            "sat_sun": "Closed",
        },
    },
    {
        "id": "barn",
        "name": "The Barn",
        "subtitle": "Patio Restaurant",
        "location_num": "06",
        "ext": "aspx",
        "payment": ["dining_dollars"],
        "border": "gold",
        "hours": {
            "mon_fri": "Grill 11:00am–7:00pm · Hot Table 11:00am–2:00pm · Distractions 2:00pm–7:00pm",
            "sat_sun": "Closed",
        },
    },
]


# ----------------------------------------------------------------------------
# Retail / franchise / convenience locations — no live menus to scrape
# ----------------------------------------------------------------------------
STATIC_LOCATIONS = [
    {
        "id": "hub",
        "name": "HUB Plaza",
        "subtitle": "Retail Food Court",
        "payment": ["dining_dollars"],
        "border": "gold",
        "menu_url": "https://dining.ucr.edu/campus-dining/hub-plaza-dining",
        "menu_format": "external",
        "hours": {"mon_fri": "Most vendors 8:00am–7:00pm", "sat_sun": "Most closed"},
        "vendors": [
            {"name": "Chronic Tacos",            "menu": "https://chronictacos.com/", "hours": "Mon–Thu 8am–7pm · Fri 8am–6pm"},
            {"name": "The Coffee Bean & Tea Leaf", "menu": "https://www.coffeebean.com/pages/menu", "hours": "Mon–Fri 6:30am–9pm · Sat–Sun 10:30am–5:30pm"},
            {"name": "The Habit Burger Grill",   "menu": "https://order.habitburger.com/", "hours": "Mon–Thu 8am–9pm · Fri 8am–8pm · Sat 11am–4pm"},
            {"name": "The Halal Shack",          "menu": "https://thehalalshack.com/discover-deliciousness/menu/", "hours": "Mon–Thu 11am–6pm · Fri 11am–5pm"},
            {"name": "Hibachi-San",              "menu": "https://dining.ucr.edu/campus-dining/hub-plaza-dining", "hours": "Mon–Thu 10am–7pm · Fri 10am–6pm"},
            {"name": "Panda Express",            "menu": "https://www.pandaexpress.com/menu", "hours": "Mon–Thu 9am–7pm · Fri 9am–6pm"},
            {"name": "Scoops",                   "menu": "https://dining.ucr.edu/campus-dining/hub-plaza-dining", "hours": "Mon–Thu 12pm–6pm · Fri 12pm–5pm"},
            {"name": "Subway",                   "menu": "https://www.subway.com/en-us/menunutrition", "hours": "Mon–Thu 8am–9pm · Fri 8am–7pm · Sun 12pm–4pm"},
        ],
    },
]


def foodpro_url(loc):
    """Build the shortmenu URL for a FoodPro location."""
    from urllib.parse import urlencode
    qs = urlencode({
        "sName": "University of California, Riverside Dining Services",
        "locationNum": loc["location_num"],
        "locationName": loc["name"],
        "naFlag": "1",
    })
    return f"{FOODPRO_BASE}/shortmenu.{loc['ext']}?{qs}"
