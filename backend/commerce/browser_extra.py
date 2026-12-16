"""The sales history as an Excel-ready CSV, and Paymob's return, resume and webhook
addresses (``/api/paymob/...``: the addresses Paymob is configured with).
"""

import json
import re
from datetime import date

from django.http import Http404, HttpResponse, HttpResponseRedirect, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from kent import browser_session as sessions

from . import history, payment_api

# ---------- Sales history export ----------
def _title(row):
    return row["title"]["ar"]


def _day(value):
    return str(value or "")[:10]


COLUMNS = {
    "transactions": [
        ("التاريخ", lambda r: _day(r["placedAt"])),
        ("رقم الطلب", lambda r: r["order"]),
        ("العميل", lambda r: r["customer"]),
        ("الموبايل", lambda r: r["phone"]),
        ("المنتج", _title),
        ("الخيارات", lambda r: " / ".join(r["options"])),
        ("الكمية", lambda r: r["quantity"]),
        ("سعر القطعة", lambda r: r["unitPrice"]),
        ("رسوم التخصيص", lambda r: r["customizationCharge"]),
        ("الإجمالي", lambda r: r["lineTotal"]),
        ("الحالة", lambda r: r["status"]),
        ("محتسب", lambda r: "نعم" if r["counted"] else "لا"),
    ],
    "customers": [
        ("العميل", lambda r: r["name"]),
        ("البريد", lambda r: r["email"]),
        ("الموبايل", lambda r: r["phone"]),
        ("الطلبات", lambda r: r["orders"]),
        ("القطع", lambda r: r["units"]),
        ("إجمالي المشتريات", lambda r: r["spent"]),
        ("أول طلب", lambda r: _day(r.get("firstOrderAt"))),
        ("آخر طلب", lambda r: _day(r.get("lastOrderAt"))),
        ("نشط", lambda r: "نعم" if r["active"] else "لا"),
        ("المنتجات", lambda r: " | ".join(f"{x['title']['ar']} × {x['units']}" for x in r["products"])),
    ],
    "products": [
        ("المنتج", _title),
        ("الفئة", lambda r: r["category"]),
        ("الحالة", lambda r: r["status"]),
        ("القطع المباعة", lambda r: r["units"]),
        ("الطلبات", lambda r: r["orders"]),
        ("العملاء", lambda r: r["customers"]),
        ("الإيراد", lambda r: r["revenue"]),
        ("آخر بيع", lambda r: _day(r.get("lastSoldAt"))),
        ("المخزون", lambda r: "غير متتبع" if r.get("stock") is None else r["stock"]),
        ("يكفي (يوم)", lambda r: "" if r.get("stockCoverDays") is None else r["stockCoverDays"]),
    ],
}
VIEWS = {"transactions": history.transactions, "customers": history.customers, "products": history.products}


def _text(value):
    if value is None:
        return ""
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def cell(value):
    """Every cell quoted; spreadsheet formulas neutralised."""
    text = _text(value)
    if re.match(r"^[=+\-@]", text) and not re.match(r"^-?\d", text):
        text = "'" + text
    return '"' + text.replace('"', '""') + '"'


@require_GET
def history_csv(request, tab):
    """Every row of a history tab, same filters as the screen, as a CSV file
    Excel opens with Arabic intact (UTF-8 BOM, CRLF)."""
    if tab not in VIEWS:
        raise Http404
    query = request.GET.copy()
    for key in list(query):
        if key not in ("from", "to", "q", "sort", "category", "sold"):
            del query[key]
        else:
            query[key] = query[key][:100]
    query["all"] = "1"
    request.GET = query
    response = VIEWS[tab](request)
    if response.status_code != 200:
        response.render()
        return response
    spec = COLUMNS[tab]
    lines = [",".join(cell(name) for name, _ in spec)]
    lines += [",".join(cell(get(row)) for _, get in spec) for row in response.data["rows"]]
    reply = HttpResponse("﻿" + "\r\n".join(lines), content_type="text/csv; charset=utf-8")
    reply["Content-Disposition"] = f'attachment; filename="kent-history-{tab}-{date.today().isoformat()}.csv"'
    reply["Cache-Control"] = "no-store"
    return reply


# ---------- Paymob ----------
def _locale(request):
    return "en" if request.GET.get("lang") == "en" else "ar"


def _see_other(url):
    response = HttpResponseRedirect(url, status=303)
    response.status_code = 303
    response["Cache-Control"] = "no-store"
    response["Referrer-Policy"] = "no-referrer"
    return response


@require_GET
def paymob_return(request, number):
    """Paymob sends the customer back here after paying."""
    return _see_other(f"/{_locale(request)}/order-confirmation?number={number}&paymob=return")


@require_GET
def paymob_resume(request, number):
    """"Complete payment" for an order awaiting card payment: back to Paymob,
    or to the order page when that is no longer possible."""
    fallback = f"/{_locale(request)}/order-confirmation?number={number}"
    if not sessions.customer_from_cookie(request):
        return _see_other(fallback)
    try:
        response = payment_api.resume_paymob(request, number=number)
    except Exception:  # Paymob unreachable or misconfigured: show the order.
        return _see_other(fallback)
    url = response.data.get("checkoutUrl") if response.status_code == 200 and isinstance(response.data, dict) else None
    return _see_other(url or fallback)


@csrf_exempt
@require_POST
def paymob_webhook(request):
    """Paymob's server-to-server notification. Checked here for shape and
    size; the HMAC signature is verified by the payment code."""
    if not re.fullmatch(r"[a-fA-F\d]{128}", request.GET.get("hmac", "")):
        return JsonResponse({"code": "invalid_signature"}, status=403)
    if len(request.body) > 262144:
        return JsonResponse({"code": "too_large"}, status=413)
    try:
        json.loads(request.body)
    except ValueError:
        return JsonResponse({"code": "invalid_payload"}, status=400)
    return payment_api.paymob_webhook(request)
