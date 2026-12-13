"""Paymob Egypt's hosted card checkout and signed transaction callbacks."""

import hashlib
import hmac
import http.client
import json
import re
from dataclasses import dataclass
from urllib.parse import urlencode, urlsplit

from django.conf import settings

CARD_METHOD = "paymob_card"
HOSTED_CHECKOUT = "https://eg.checkout.paymob.com/"
LINK_TTL_SECONDS = 900


@dataclass(frozen=True)
class PaymobConfig:
    site_url: str
    public_key: str
    secret_key: str
    integration_ids: tuple[int, ...]


def configuration():
    mode = settings.PAYMOB_MODE
    if mode not in {"test", "live"} or not settings.PAYMOB_HMAC_SECRET:
        return None
    public_key, secret_key = settings.PAYMOB_PUBLIC_KEY, settings.PAYMOB_SECRET_KEY
    if not public_key.removeprefix("egy_").startswith(f"pk_{mode}_"):
        return None
    if not secret_key.removeprefix("egy_").startswith(f"sk_{mode}_"):
        return None
    try:
        site = urlsplit(settings.PAYMOB_SITE_URL)
        ids = tuple(dict.fromkeys(int(part.strip()) for part in settings.PAYMOB_INTEGRATION_IDS.split(",")))
        if site.scheme != "https" or not site.hostname or site.username or site.password:
            return None
        if site.path not in ("", "/") or site.query or site.fragment or any(i <= 0 for i in ids):
            return None
        if site.port not in (None, 443) or any(c.isspace() for c in site.netloc):
            return None
    except ValueError:
        return None
    return PaymobConfig(f"https://{site.netloc}", public_key, secret_key, ids)


class PaymobUnavailable(Exception):
    pass


def hosted_url(config: PaymobConfig, client_secret: str):
    return HOSTED_CHECKOUT + "?" + urlencode({"publicKey": config.public_key, "clientSecret": client_secret})


def create_intention(config: PaymobConfig, order, locale="ar"):
    address = order.shipping_address
    amount = int(order.total * 100)
    payload = {
        "amount": amount,
        "currency": order.currency,
        "payment_methods": list(config.integration_ids),
        "items": [{
            "name": f"Kent Fine Touch #{order.number}",
            "amount": amount,
            "description": f"Order #{order.number}",
            "quantity": 1,
        }],
        "billing_data": {
            "first_name": address["name"].split()[0],
            "last_name": " ".join(address["name"].split()[1:]) or "NA",
            "email": order.contact["email"],
            "phone_number": "+20" + address["phone"][1:],
            "country": "EG",
            "city": address["city"],
            "state": address["governorate"],
            "street": address["line1"],
            "building": "NA",
            "apartment": "NA",
            "floor": "NA",
        },
        "expiration": LINK_TTL_SECONDS,
        "special_reference": str(order.pk),
        "notification_url": config.site_url + "/api/paymob/webhook",
        # The browser comes back to the language the customer was using.
        "redirection_url": config.site_url + f"/api/paymob/return/{order.number}?lang={locale}",
    }
    connection = http.client.HTTPSConnection("accept.paymob.com", timeout=8)
    try:
        connection.request("POST", "/v1/intention/", json.dumps(payload), {
            "Authorization": f"Token {config.secret_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        })
        response = connection.getresponse()
        if response.status != 201:
            raise PaymobUnavailable
        data = json.loads(response.read(262144))
        provider_id = data["intention_order_id"]
        client_secret = data["client_secret"]
        if type(provider_id) is not int or not 0 < provider_id < 2**63:
            raise PaymobUnavailable
        if not isinstance(client_secret, str) or not client_secret or len(client_secret) > 4096:
            raise PaymobUnavailable
        return provider_id, client_secret
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException) as exc:
        raise PaymobUnavailable from exc
    finally:
        connection.close()


HMAC_FIELDS = (
    "amount_cents", "created_at", "currency", "error_occured",
    "has_parent_transaction", "id", "integration_id", "is_3d_secure",
    "is_auth", "is_capture", "is_refunded", "is_standalone_payment",
    "is_voided", "order.id", "owner", "pending", "source_data.pan",
    "source_data.sub_type", "source_data.type", "success",
)


def signed_transaction(payload, signature):
    secret = settings.PAYMOB_HMAC_SECRET
    if not secret or not re.fullmatch(r"[0-9a-fA-F]{128}", signature or ""):
        return None
    if not isinstance(payload, dict) or payload.get("type") != "TRANSACTION":
        return None
    obj = payload.get("obj")
    values = []
    try:
        for path in HMAC_FIELDS:
            value = obj
            for key in path.split("."):
                value = value[key]
            if type(value) not in (str, int, bool, type(None)):
                return None
            values.append(value if isinstance(value, str) else json.dumps(value))
    except (KeyError, TypeError):
        return None
    expected = hmac.new(secret.encode(), "".join(values).encode(), hashlib.sha512).hexdigest()
    return obj if hmac.compare_digest(expected, signature.lower()) else None
