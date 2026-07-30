"""
Parser for UCR FoodPro shortmenu pages.

Document order matters: a FoodPro page is a flat sequence of
  shortmenumeals (e.g. "Lunch")
  shortmenucats  (e.g. "-- Wok Kitchen --")
  shortmenuItemRow (one per item, contains shortmenurecipes + menuIcon images)

We walk the document and track the current meal/category as state.
"""

from __future__ import annotations
import re
from dataclasses import dataclass, field
from typing import Iterable

import requests
from bs4 import BeautifulSoup, Tag


HEADERS = {
    "User-Agent": "ScottySwipes/0.1 (UCR student menu aggregator; contact: aditya.popuri14@gmail.com)"
}

# alt text on icons → normalized dietary/allergen tag
TAG_NORMALIZE = {
    "Vegan": "vegan",
    "Vegetarian": "vegetarian",
    "Gluten Free": "gluten_free",
    "Halal": "halal",
    "Milk": "milk",
    "Eggs": "eggs",
    "Fish": "fish",
    "Shellfish": "shellfish",
    "Tree Nuts": "tree_nuts",
    "Peanuts": "peanuts",
    "Wheat": "wheat",
    "Soybeans": "soybeans",
    "Sesame": "sesame",
}

DIETARY_TAGS = {"vegan", "vegetarian", "gluten_free", "halal"}


@dataclass
class MenuItem:
    name: str
    meal: str            # Breakfast / Lunch / Dinner / Brunch / etc.
    station: str         # e.g. "Wok Kitchen"
    dietary: list[str]   # vegan, vegetarian, gluten_free, halal
    allergens: list[str] # milk, eggs, ... — things to AVOID
    label_url: str | None  # link to nutrition label page

    def as_dict(self) -> dict:
        return {
            "name": self.name,
            "meal": self.meal,
            "station": self.station,
            "dietary": self.dietary,
            "allergens": self.allergens,
            "label_url": self.label_url,
        }


@dataclass
class LocationMenu:
    location_id: str
    location_name: str
    date: str | None       # e.g. "05/25/2026" — extracted from label links
    items: list[MenuItem] = field(default_factory=list)
    error: str | None = None

    def as_dict(self) -> dict:
        return {
            "location_id": self.location_id,
            "location_name": self.location_name,
            "date": self.date,
            "items": [i.as_dict() for i in self.items],
            "error": self.error,
        }


def _clean_category(text: str) -> str:
    # FoodPro headers look like "-- Wok Kitchen --"
    return text.strip().strip("- ").strip()


def _extract_date(soup: BeautifulSoup) -> str | None:
    # The label.aspx links contain dtdate=MM%2fDD%2fYYYY
    for a in soup.find_all("a", href=True):
        m = re.search(r"dtdate=(\d{2})%2f(\d{2})%2f(\d{4})", a["href"])
        if m:
            return f"{m.group(1)}/{m.group(2)}/{m.group(3)}"
    return None


def _walk_menu(soup: BeautifulSoup) -> Iterable[MenuItem]:
    """Yield MenuItem in document order, carrying meal/station context."""
    current_meal = "Menu"
    current_station = ""
    target_classes = {"shortmenumeals", "shortmenucats", "shortmenuItemRow"}

    for el in soup.find_all(True):
        cls = set(el.get("class") or [])
        if not (cls & target_classes):
            continue

        if "shortmenumeals" in cls:
            text = el.get_text(strip=True)
            if text:
                current_meal = text
        elif "shortmenucats" in cls:
            current_station = _clean_category(el.get_text(strip=True))
        elif "shortmenuItemRow" in cls:
            item = _parse_item(el, current_meal, current_station)
            if item:
                yield item


def _parse_item(row: Tag, meal: str, station: str) -> MenuItem | None:
    recipe = row.find(class_="shortmenurecipes")
    if not recipe:
        return None
    link = recipe.find("a")
    name = (link.get_text(strip=True) if link else recipe.get_text(strip=True)).strip()
    if not name:
        return None
    label_url = link["href"] if link and link.get("href") else None

    dietary, allergens = [], []
    for img in row.find_all("img", class_="menuIcon"):
        alt = img.get("alt", "").strip()
        tag = TAG_NORMALIZE.get(alt)
        if not tag:
            continue
        (dietary if tag in DIETARY_TAGS else allergens).append(tag)

    return MenuItem(
        name=name,
        meal=meal,
        station=station,
        dietary=dietary,
        allergens=allergens,
        label_url=label_url,
    )


def fetch_location(url: str, location_id: str, location_name: str, *, timeout: int = 25) -> LocationMenu:
    """Fetch and parse a FoodPro shortmenu page. Returns a LocationMenu (with .error set on failure)."""
    menu = LocationMenu(location_id=location_id, location_name=location_name, date=None)
    try:
        resp = requests.get(url, headers=HEADERS, timeout=timeout)
        resp.raise_for_status()
    except requests.RequestException as e:
        menu.error = f"fetch failed: {e}"
        return menu

    soup = BeautifulSoup(resp.text, "html.parser")
    menu.date = _extract_date(soup)
    menu.items = list(_walk_menu(soup))
    if not menu.items:
        # Page rendered, but no items today — either closed or DOM changed.
        # If we see the shortmenu skeleton, it's closed; otherwise DOM drift.
        has_skeleton = bool(soup.find(class_="shortmenuMealTable") or soup.find(class_="shortmenubody"))
        menu.error = "closed (no menu posted for this date)" if has_skeleton else "no items found (DOM may have changed)"
    return menu
