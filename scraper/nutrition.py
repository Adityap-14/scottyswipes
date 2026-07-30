"""
Parser for FoodPro's per-item nutrition label pages (label.aspx).

A label page looks roughly like:
    <h1>Item Name</h1>
    <div class="nf-container">
      <div class="nf-calorie-count">320</div>
      <div class="nf-row"><h4 class="nf-label-heavy">Total Fat</h4> 12g ...</div>
      <div class="nf-row"><h4 class="nf-label-heavy">Protein</h4> 28g ...</div>
      ...
    </div>

We extract calories + macro grams via the `.nf-label-heavy` headers, since the
DOM places the value as a text node immediately after each label.
"""

from __future__ import annotations
import re
from dataclasses import dataclass

import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "ScottySwipes/0.1 (UCR student menu aggregator; contact: aditya.popuri14@gmail.com)"
}

# Map FoodPro label text -> the field we want on the menu item.
LABEL_MAP = {
    "total fat":           "fat_g",
    "saturated fat":       "saturated_fat_g",
    "cholesterol":         "cholesterol_mg",
    "sodium":              "sodium_mg",
    "total carbohydrate":  "carbs_g",
    "dietary fiber":       "fiber_g",
    "total sugars":        "sugars_g",
    "protein":             "protein_g",
}

# Pull the numeric value (with optional decimal) from text like "12g" or "230mg".
VALUE_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(g|mg)?", re.IGNORECASE)


@dataclass
class Nutrition:
    kcal: int | None = None
    protein_g: float | None = None
    carbs_g: float | None = None
    fat_g: float | None = None
    saturated_fat_g: float | None = None
    cholesterol_mg: float | None = None
    sodium_mg: float | None = None
    fiber_g: float | None = None
    sugars_g: float | None = None
    serving: str | None = None

    def as_dict(self) -> dict:
        return {k: v for k, v in self.__dict__.items() if v is not None}


def parse(html: str) -> Nutrition:
    soup = BeautifulSoup(html, "html.parser")
    n = Nutrition()

    cal_el = soup.find(class_="nf-calorie-count")
    if cal_el:
        m = VALUE_RE.search(cal_el.get_text(strip=True))
        if m:
            try: n.kcal = int(float(m.group(1)))
            except ValueError: pass

    # Serving size lives in a `.nf-row.nf-serving` with `.nf-right-value`.
    serv = soup.select_one(".nf-row.nf-serving .nf-right-value")
    if serv:
        n.serving = serv.get_text(strip=True)

    # Macros: each label sits in a <h4 class="nf-label-heavy"> inside a row.
    # The value text follows the </h4> as a sibling text node ("Total Fat" -> "  0.2g").
    for h in soup.find_all("h4", class_="nf-label-heavy"):
        label = h.get_text(strip=True).lower().rstrip(":")
        field = LABEL_MAP.get(label)
        if not field:
            continue
        # Find sibling text after the <h4>.
        sibling = h.next_sibling
        text = ""
        while sibling is not None:
            if isinstance(sibling, str):
                text += sibling
            elif getattr(sibling, "name", None) and sibling.name.lower() in ("br", "span", "em"):
                text += sibling.get_text(" ", strip=True)
            else:
                break  # hit the next block element
            sibling = sibling.next_sibling
        m = VALUE_RE.search(text)
        if m:
            try: setattr(n, field, float(m.group(1)))
            except ValueError: pass

    return n


def fetch(url: str, *, timeout: int = 15) -> Nutrition | None:
    """Fetch a label URL and parse it. Returns None on network failure."""
    try:
        r = requests.get(url, headers=HEADERS, timeout=timeout)
        r.raise_for_status()
    except requests.RequestException:
        return None
    return parse(r.text)
