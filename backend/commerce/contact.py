"""Contact validation shared by storefront accounts and delivery."""

import re

from django.core.exceptions import ValidationError
from django.core.validators import EmailValidator

_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
_PUBLIC_EMAIL = EmailValidator(allowlist=[])
_ADDRESS_FIELDS = ("name", "line1", "line2", "city", "governorate")


def registration_email(value):
    if not isinstance(value, str):
        return None
    email = value.strip().lower()
    local, separator, domain = email.rpartition("@")
    if not separator or len(email) > 254 or len(local) > 64 or domain.startswith("["):
        return None
    try:
        _PUBLIC_EMAIL(email)
    except ValidationError:
        return None
    return email


def egyptian_mobile(value):
    """Normalize an Egyptian mobile number to its local, 11-digit form."""
    if not isinstance(value, str):
        return None
    phone = re.sub(r"[\s().-]", "", value.translate(_DIGITS))
    if phone.startswith("+20"):
        phone = "0" + phone[3:]
    elif phone.startswith("0020"):
        phone = "0" + phone[4:]
    return phone if re.fullmatch(r"01[0125][0-9]{8}", phone) else None


def optional_mobile(value):
    if value is None or (isinstance(value, str) and not value.strip()):
        return ""
    return egyptian_mobile(value)


def address_values(data):
    values = {
        key: value.strip()[:300] if isinstance(value := data.get(key), str) else ""
        for key in _ADDRESS_FIELDS
    }
    errors = {
        key: "required" for key, value in values.items() if key != "line2" and not value
    }
    phone = optional_mobile(data.get("phone"))
    if not phone:
        errors["phone"] = "required" if phone == "" else "invalid"
    values["phone"] = phone or ""
    return values, errors
