"""What the storefront and the admin are shown of a product.

Every function takes a product record (``records.to_record``) with its stored
image addresses, which are the Shopify source URLs or ``/uploads/...``.

Review keys and kinds are worked out from those stored addresses. The
addresses browsers load (the local ``/media/`` copy, or Supabase on the live
site) are swapped in last, by ``deliver``.
"""

import hashlib
import json
import re
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path

from files.storage import delivery_url, media_index

DATA = Path(__file__).resolve().parent / "data"


@lru_cache(maxsize=None)
def _data(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def office_classifications():
    return _data("image-classifications.json")


def office_contents_review():
    return _data("reviewed-contents.json")


def detail_contents():
    return _data("content-review.json")


def detail_media():
    return _data("media-review.json")


def _sha256(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def review_key(url):
    """The key of the reviewed files: the hash in a downloaded /media/ file
    name, otherwise the SHA-256 of the source URL."""
    local = re.match(r"^/media/([a-f0-9]{64})\.[a-z0-9]+$", url, re.IGNORECASE)
    return local[1] if local else _sha256(url)


# ---------- Image kinds ----------
def reviewed_kind(url):
    key = review_key(url)
    value = office_classifications().get(key)
    if value is None:
        value = (detail_media().get(key) or {}).get("kind")
    return value if value in ("product", "dimensions") else None


def resolve_kind(image):
    """Staff choice, then the reviewed classification, then "product"."""
    return image.get("kind") or reviewed_kind(image["url"]) or "product"


def stored_image(image):
    """Stored form: `kind` only when staff chose something other than the
    default, so unchanged products stay identical (and quiet in the audit)."""
    clean = {"url": image["url"], "alt": image.get("alt", ""), "position": image["position"]}
    kind = image.get("kind")
    if kind and kind != (reviewed_kind(image["url"]) or "product"):
        clean["kind"] = kind
    return clean


def with_kinds(images):
    return [{**image, "kind": resolve_kind(image)} for image in images]


def main_image(images):
    """The first product photo; a dimension image only when there is none."""
    return next((i for i in images if i.get("kind") != "dimensions"), images[0] if images else None)


# ---------- Visibility and allow-lists ----------
def is_public(record):
    return record["status"] == "Active" and not record.get("deletedAt")


def reviewed_public_copy(value, translation):
    """English is published only once its translation is marked complete."""
    return {"ar": value.get("ar", ""), "en": value.get("en", "") if translation == "complete" else ""}


def public_product(record):
    """Explicit allow-list: never private import data, costs or SKUs."""
    product = {
        "id": record["id"],
        "handle": record["handle"],
        "title": reviewed_public_copy(record["title"], record["translation"]),
        "description": reviewed_public_copy(record["description"], record["translation"]),
        "category": record["category"],
        "type": record["type"],
        "images": with_kinds(record["images"]),
        "variants": [
            {
                "id": v["id"], "options": v["options"], "sku": "", "price": v["price"],
                "inventory": v["inventory"], "tracker": v["tracker"], "policy": v["policy"],
                "image": v["image"], "incomplete": v["incomplete"],
            }
            for v in record["variants"]
        ],
        "attributes": record["attributes"],
        "customization": record["customization"],
    }
    if record["category"] == "office-sets" and record.get("officeSetCopy"):
        product["officeSetCopy"] = record["officeSetCopy"]
    return product


def card_product(product):
    """Lightweight card: one image and only purchase-relevant fields."""
    image = main_image(product["images"])
    return {
        "id": product["id"],
        "handle": product["handle"],
        "title": product["title"],
        "category": product["category"],
        "image": {"url": image["url"], "alt": image["alt"]} if image else None,
        "variants": [
            {k: v[k] for k in ("id", "options", "price", "inventory", "tracker", "policy", "incomplete")}
            for v in product["variants"]
        ],
        "attributes": product["attributes"],
        # Personalization is free on every product (owner rule).
        "customizationCharge": 0,
    }


def available(variant):
    return (
        not variant["incomplete"]
        and variant["price"] > 0
        and (not variant["tracker"] or variant["policy"] == "continue" or variant["inventory"] > 0)
    )


def lowest_price(card):
    prices = [v["price"] for v in card["variants"] if v["price"] > 0]
    return min(prices) if prices else None


def by_price_high(cards):
    """Highest price first; products without a price last."""
    priced = [c for c in cards if lowest_price(c) is not None]
    unpriced = [c for c in cards if lowest_price(c) is None]
    return sorted(priced, key=lambda c: -lowest_price(c)) + unpriced


def apply_order(cards, ids):
    """Saved order first; products added since follow, highest price first."""
    default = by_price_high(cards)
    if not ids:
        return default
    rank = {pid: n for n, pid in enumerate(ids)}
    ranked = sorted((c for c in cards if c["id"] in rank), key=lambda c: rank[c["id"]])
    return ranked + [c for c in default if c["id"] not in rank]


# ---------- Delivery addresses ----------
def deliver_url(url, index=None):
    if not url:
        return url
    index = media_index() if index is None else index
    return delivery_url(index.get(url) or url)


def deliver(product, index=None):
    """Swaps in the addresses browsers load: the local /media/ copy of an
    imported photo, or its Supabase address on the live site. Applied last,
    after every review lookup."""
    index = media_index() if index is None else index
    result = dict(product)
    if "images" in product:
        result["images"] = [{**i, "url": deliver_url(i["url"], index)} for i in product["images"]]
    if "variants" in product:
        result["variants"] = [
            {**v, "image": deliver_url(v["image"], index)} if "image" in v else v for v in product["variants"]
        ]
    if isinstance(product.get("image"), dict):
        result["image"] = {**product["image"], "url": deliver_url(product["image"]["url"], index)}
    return result


def thumbnail_url(url, index):
    """Staff thumbnail: the local copy when there is one, otherwise a resized
    rendition from the Shopify CDN rather than the full original."""
    if index.get(url):
        return delivery_url(index[url])
    if not url.startswith("https://cdn.shopify.com/"):
        return delivery_url(url)
    from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query["width"] = "480"
    return urlunsplit(parts._replace(query=urlencode(query)))


# ---------- Office sets ----------
OFFICE_DESCRIPTION = {
    "ar": "طقم مكتب خشبي لتنظيم أدوات المكتب والأوراق الشخصية.",
    "en": "A wooden desk set for organizing office essentials and personal papers.",
}
# The images of these historical sets show stitching or material samples.
MATERIAL_REVIEW = {"prd_7983802f730bf29fbfaf", "prd_a5ae253a1eed54aec885"}


def _material_conflict(product):
    title = product["title"].get("ar", "") + product["title"].get("en", "")
    return product["id"] in MATERIAL_REVIEW or bool(re.search(r"leather|جلد", title, re.IGNORECASE))


def office_wood_confirmed(product):
    classes = office_classifications()
    return (
        product["id"].startswith("prd_")
        and not _material_conflict(product)
        and any(classes.get(review_key(i["url"])) == "product" for i in product["images"])
    )


def office_gallery(product):
    gallery = {"product": [], "dimensions": []}
    for image in product["images"]:
        gallery["dimensions" if image.get("kind") == "dimensions" else "product"].append(
            {"url": image["url"], "alt": image["alt"]}
        )
    return gallery


def office_contents(product):
    reviewed = office_contents_review().get(product["id"], [])
    edited = (product.get("officeSetCopy") or {}).get("contentsAr")
    if edited is None:
        return reviewed
    return [{"ar": ar, "en": next((i["en"] for i in reviewed if i["ar"] == ar), "")} for ar in edited]


def office_public_copy(product):
    edited = (product.get("officeSetCopy") or {}).get("descriptionAr")
    if edited is not None:
        description = {"ar": edited, "en": OFFICE_DESCRIPTION["en"] if edited == OFFICE_DESCRIPTION["ar"] else ""}
    elif office_wood_confirmed(product):
        description = dict(OFFICE_DESCRIPTION)
    else:
        description = {"ar": "", "en": ""}
    title = {"ar": "طقم مكتب", "en": "Office Desk Set"} if _material_conflict(product) else product["title"]
    return {"title": title, "description": description}


# ---------- Accessories and crystal ----------
ACCESSORY_LABELS = {
    "ar": {
        "type": "النوع", "material": "الخامة", "components": "التجهيزات",
        "pending": "تفاصيل المنتج قيد المراجعة.",
        "wood": "خشب", "crystal": "كريستال",
        "clock": "ساعة مكتبية", "pen": "حامل أقلام", "cards": "حامل كروت",
        "name": "موضع للوحة الاسم", "cup": "مقلمة",
        "sweets": ["علبة تقديم حلوى", "علبة لتقديم الحلوى والبونبون."],
        "tissue": ["حافظة مناديل مكتبية", "حافظة توضع على سطح المكتب لتنظيم عبوة المناديل."],
        "nameplate": ["حامل لوحة اسم", "حامل لعرض لوحة الاسم والمسمى الوظيفي على المكتب."],
        "business": ["ستاند كريستال بساعة مكتبية", "يجمع بين ساعة مكتبية وحامل كروت وحوامل للأقلام."],
        "stand": ["ستاند كريستال بساعة مكتبية", "ساعة مكتبية على قاعدة كريستال مع حامل للأقلام."],
        "diamond": ["ساعة كريستال مكتبية", "ساعة مكتبية بتصميم كريستالي."],
        "organizer": ["ستاند كريستال بساعة مكتبية", "ساعة مكتبية مع حامل كروت ومقلمة."],
    },
    "en": {
        "type": "Product type", "material": "Material", "components": "Features",
        "pending": "Product details are under review.",
        "wood": "Wood", "crystal": "Crystal",
        "clock": "Desk clock", "pen": "Pen holder", "cards": "Card holder",
        "name": "Nameplate area", "cup": "Pen cup",
        "sweets": ["Sweets box", "A box for serving sweets and bonbons."],
        "tissue": ["Desktop tissue holder", "A holder for keeping a tissue pack in place on a desk."],
        "nameplate": ["Nameplate holder", "A desk holder for displaying a nameplate or job title."],
        "business": ["Crystal desk clock stand", "A desk clock with a card holder and pen holders."],
        "stand": ["Crystal desk clock stand", "A desk clock on a crystal base with a pen holder."],
        "diamond": ["Crystal desk clock", "A desk clock with a crystal design."],
        "organizer": ["Crystal desk clock stand", "A desk clock with a card holder and pen cup."],
    },
}
SUBJECTS = ("sweets", "tissue", "nameplate", "business", "stand", "diamond", "organizer")
FEATURES = ("clock", "pen", "cards", "name", "cup")


def fingerprint(product):
    """sha256 of the JSON array [title.ar, description.ar] (as stored reviews expect)."""
    text = json.dumps([product["title"]["ar"], product["description"]["ar"]], ensure_ascii=False, separators=(",", ":"))
    return _sha256(text)


def detail_gallery(product):
    media = detail_media()
    gallery = {"product": [], "dimensions": []}
    for image in product["images"]:
        if image.get("kind") == "dimensions":
            gallery["dimensions"].append({"url": image["url"], "alt": image["alt"]})
        else:
            item = {"url": image["url"], "alt": image["alt"]}
            frame = (media.get(review_key(image["url"])) or {}).get("frame")
            if frame:
                item["frame"] = frame
            gallery["product"].append(item)
    return gallery


def detail_copy(product, locale):
    labels = ACCESSORY_LABELS[locale]
    pending = {"summary": "", "description": labels["pending"], "specifications": []}
    review = detail_contents().get(product["id"])
    # A staff edit can change the evidence: published claims then need a new review.
    if not review or review.get("fingerprint") != fingerprint(product):
        return pending
    subject = review.get("subject")
    if subject not in SUBJECTS:
        return pending
    name, description = labels[subject]
    specifications = [{"label": labels["type"], "value": name}]
    if review.get("material") in ("wood", "crystal"):
        specifications.append({"label": labels["material"], "value": labels[review["material"]]})
    confirmed = [labels[f] for f in FEATURES if f in (review.get("features") or [])]
    if confirmed:
        specifications.append({"label": labels["components"], "value": ("، " if locale == "ar" else ", ").join(confirmed)})
    return {"summary": name, "description": description, "specifications": specifications}


# ---------- Plain text (for metadata, JSON-LD and previews) ----------
class _Text(HTMLParser):
    SKIP = {"script", "style", "noscript", "template", "iframe", "object"}
    BLOCK = {"p", "li", "div", "h1", "h2", "h3", "h4", "td", "th"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skipping = 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skipping += 1
        elif tag == "br" and not self.skipping:
            self.parts.append(" ")

    def handle_startendtag(self, tag, attrs):
        if tag == "br" and not self.skipping:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in self.SKIP:
            self.skipping = max(0, self.skipping - 1)
        elif tag in self.BLOCK and not self.skipping:
            self.parts.append(" ")

    def handle_data(self, data):
        if not self.skipping:
            self.parts.append(data)


def plain_text(html, max_length=180):
    """Text of an HTML description, entities decoded, never markup."""
    parser = _Text()
    parser.feed(html or "")
    parser.close()
    text = re.sub(r"\s+", " ", "".join(parser.parts)).strip()
    if len(text) > max_length:
        return text[: max(0, max_length - 1)].rstrip() + "…"
    return text


# ---------- Search ----------
def normalize_lookup(source):
    """Arabic-aware lookup form: no diacritics or tatweel, unified alef and
    yeh, single spaces, lower case."""
    import unicodedata

    text = unicodedata.normalize("NFKC", source)
    text = re.sub(r"[ً-ٰٟـ]", "", text)
    text = re.sub(r"[أإآ]", "ا", text).replace("ى", "ي")
    return re.sub(r"\s+", " ", text.strip()).lower()


CATEGORY_KEYS = ("office-sets", "accessories", "crystal", "review")
_LABELS = {
    "color": "color", "colour": "color", "اللون": "color",
    "material": "material", "الخامة": "material",
    "size": "size", "المقاس": "size",
    "title": "option",
}
_LABEL_TEXT = {
    "ar": {"color": "اللون", "material": "الخامة", "size": "المقاس", "option": "الخيار"},
    "en": {"color": "Color", "material": "Material", "size": "Size", "option": "Option"},
}


def product_label(name, locale):
    key = _LABELS.get(name.strip().lower())
    return _LABEL_TEXT[locale][key] if key else name


def localized(value, locale):
    return value.get(locale) or value.get("ar") or value.get("en") or ""
