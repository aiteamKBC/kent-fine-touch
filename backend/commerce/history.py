"""Admin › History: transactions, customers and products sold.

Every figure is computed from recorded orders. Cancelled and returned orders
are listed among the transactions (with their status) but never counted in
totals. Nothing is estimated except the clearly labelled stock cover, which is
current stock divided by the actual selling rate in the chosen period.
"""

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Max, Min, Q, Sum
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from catalog.models import Product, Variant
from catalog.records import iso, number
from kent.permissions import require

from .models import Customer, Order, OrderItem

EXCLUDED = ("cancelled", "returned", Order.Status.AWAITING_PAYMENT)
ACTIVE_DAYS = 90
MAX_ROWS = 10000


def period(request):
    """[start, end) in UTC from ?from=YYYY-MM-DD&to=YYYY-MM-DD (Cairo days,
    `to` inclusive). Missing bounds mean "all time"."""
    tz = ZoneInfo(settings.TIME_ZONE)

    def day(key):
        value = request.query_params.get(key, "")
        try:
            return datetime.strptime(value, "%Y-%m-%d").date()
        except ValueError:
            return None

    start, end = day("from"), day("to")
    return (
        datetime.combine(start, time.min, tz) if start else None,
        datetime.combine(end + timedelta(days=1), time.min, tz) if end else None,
    )


def in_period(queryset, start, end, field="placed_at"):
    if start:
        queryset = queryset.filter(**{f"{field}__gte": start})
    if end:
        queryset = queryset.filter(**{f"{field}__lt": end})
    return queryset


def counted_items(start, end):
    return in_period(
        OrderItem.objects.exclude(order__status__in=EXCLUDED), start, end, "order__placed_at"
    )


def period_days(start, end):
    """Length of the period in days (all time: since the first order)."""
    first = Order.objects.exclude(status__in=EXCLUDED).aggregate(m=Min("placed_at"))["m"]
    begin = start or first
    finish = min(end, timezone.now()) if end else timezone.now()
    if not begin:
        return None
    return max(1, (finish - begin).total_seconds() / 86400)


def summary(start, end):
    items = counted_items(start, end)
    totals = items.aggregate(
        units=Sum("quantity"),
        revenue=Sum("line_total"),
        orders=Count("order", distinct=True),
        customers=Count("order__customer", distinct=True),
    )
    orders = totals["orders"] or 0
    revenue = totals["revenue"] or 0
    return {
        "orders": orders,
        "units": totals["units"] or 0,
        "revenue": number(revenue) if revenue else 0,
        "customers": totals["customers"] or 0,
        "averageOrder": number(round(revenue / orders, 2)) if orders else 0,
        "excludedOrders": in_period(Order.objects.filter(status__in=EXCLUDED), start, end).count(),
    }


def page_slice(request, size):
    if request.query_params.get("all") == "1":
        return 0, MAX_ROWS
    raw = request.query_params.get("page", "1")
    page = int(raw) if raw.isdigit() and int(raw) > 0 else 1
    return (page - 1) * size, page * size


@api_view(["GET"])
@permission_classes([require("reports:read")])
def transactions(request):
    """Who bought what, when and for how much: one row per order line."""
    start, end = period(request)
    queryset = in_period(
        OrderItem.objects.select_related("order", "order__customer"), start, end, "order__placed_at"
    )
    if q := request.query_params.get("q", "").strip():
        filters = (
            Q(title_ar__icontains=q) | Q(title_en__icontains=q)
            | Q(order__contact__name__icontains=q) | Q(order__contact__phone__icontains=q)
            | Q(order__contact__email__icontains=q)
        )
        if q.lstrip("#").isdigit():
            filters |= Q(order__number=int(q.lstrip("#")))
        queryset = queryset.filter(filters)
    total = queryset.count()
    first, last = page_slice(request, 100)
    rows = queryset.order_by("-order__placed_at", "order__number", "id")[first:last]
    return Response({
        "summary": summary(start, end),
        "total": total,
        "rows": [
            {
                "placedAt": iso(i.order.placed_at),
                "order": i.order.number,
                "status": i.order.status,
                "counted": i.order.status not in EXCLUDED,
                "customerId": str(i.order.customer_id) if i.order.customer_id else None,
                "customer": i.order.contact.get("name", ""),
                "phone": i.order.contact.get("phone", ""),
                "productId": i.product_id,
                "title": {"ar": i.title_ar, "en": i.title_en},
                "options": [o.get("value", "") for o in i.options if o.get("value") != "Default Title"],
                "quantity": i.quantity,
                "unitPrice": number(i.unit_price),
                "customizationCharge": number(i.customization_charge),
                "lineTotal": number(i.line_total),
                "personalized": bool(i.customization),
            }
            for i in rows
        ],
    })


@api_view(["GET"])
@permission_classes([require("reports:read"), require("customers:read")])
def customers(request):
    """Customers who bought in the period: counts, spend and what they bought."""
    start, end = period(request)
    items = counted_items(start, end).filter(order__customer__isnull=False)
    rows = list(
        items.values("order__customer")
        .annotate(
            orders=Count("order", distinct=True),
            units=Sum("quantity"),
            spent=Sum("line_total"),
            first=Min("order__placed_at"),
            last=Max("order__placed_at"),
        )
    )
    ids = [r["order__customer"] for r in rows]
    people = {c.id: c for c in Customer.objects.filter(pk__in=ids)}
    # Last counted order ever (not only in the period) decides activity.
    last_ever = dict(
        Order.objects.exclude(status__in=EXCLUDED)
        .filter(customer__in=ids)
        .values_list("customer")
        .annotate(m=Max("placed_at"))
    )
    bought: dict = {}
    for row in (
        items.values("order__customer", "product_id", "title_ar", "title_en")
        .annotate(units=Sum("quantity"))
        .order_by("-units")
    ):
        bought.setdefault(row["order__customer"], []).append(
            {"productId": row["product_id"], "title": {"ar": row["title_ar"], "en": row["title_en"]}, "units": row["units"]}
        )
    sort = request.query_params.get("sort", "spent")
    key = {"orders": "orders", "units": "units", "recent": "last"}.get(sort, "spent")
    rows.sort(key=lambda r: (r[key] or 0, r["spent"] or 0), reverse=True)
    now = timezone.now()
    first, last = page_slice(request, 200)
    return Response({
        "summary": summary(start, end),
        "total": len(rows),
        "rows": [
            {
                "id": str(r["order__customer"]),
                "name": f"{people[r['order__customer']].first_name} {people[r['order__customer']].last_name}".strip(),
                "email": people[r["order__customer"]].email or "",
                "phone": people[r["order__customer"]].phone,
                "orders": r["orders"],
                "units": r["units"] or 0,
                "spent": number(r["spent"] or 0),
                "firstOrderAt": iso(r["first"]),
                "lastOrderAt": iso(r["last"]),
                "active": bool(last_ever.get(r["order__customer"]))
                and (now - last_ever[r["order__customer"]]).days < ACTIVE_DAYS,
                "repeat": r["orders"] > 1,
                "products": bought.get(r["order__customer"], []),
            }
            for r in rows[first:last]
            if r["order__customer"] in people
        ],
    })


@api_view(["GET"])
@permission_classes([require("reports:read")])
def products(request):
    """Every product with what it sold in the period, best sellers first.
    Products that sold nothing are included, so slow sellers are visible."""
    start, end = period(request)
    category = request.query_params.get("category", "")
    sold = {
        r["product_id"]: r
        for r in counted_items(start, end)
        .exclude(product__isnull=True)
        .values("product_id")
        .annotate(
            units=Sum("quantity"),
            orders=Count("order", distinct=True),
            revenue=Sum("line_total"),
            customers=Count("order__customer", distinct=True),
            last=Max("order__placed_at"),
        )
    }
    catalog = Product.objects.filter(Q(deleted_at__isnull=True) | Q(pk__in=sold.keys()))
    if category:
        catalog = catalog.filter(category=category)
    stock = dict(
        Variant.objects.exclude(tracker="")
        .values_list("product")
        .annotate(n=Sum("inventory"))
    )
    tracked = set(Variant.objects.exclude(tracker="").values_list("product", flat=True))
    days = period_days(start, end)
    rows = []
    for p in catalog.only("id", "title_ar", "title_en", "category", "status", "deleted_at"):
        s = sold.get(p.id, {})
        units = s.get("units") or 0
        on_hand = stock.get(p.id) if p.id in tracked else None
        rate = units / days if days and units else 0
        rows.append({
            "productId": p.id,
            "title": {"ar": p.title_ar, "en": p.title_en},
            "category": p.category,
            "status": "Deleted" if p.deleted_at else p.status,
            "units": units,
            "orders": s.get("orders") or 0,
            "customers": s.get("customers") or 0,
            "revenue": number(s.get("revenue") or 0),
            "lastSoldAt": iso(s.get("last")),
            "stock": on_hand,
            # Days the current stock lasts at the period's actual selling rate.
            "stockCoverDays": round(max(on_hand, 0) / rate) if rate and on_hand is not None else None,
        })
    sort = request.query_params.get("sort", "units")
    key = {"revenue": "revenue", "orders": "orders", "customers": "customers"}.get(sort, "units")
    rows.sort(key=lambda r: (r[key], r["revenue"]), reverse=True)
    if request.query_params.get("sold") == "1":
        rows = [r for r in rows if r["units"]]
    first, last = page_slice(request, 300)
    return Response({
        "summary": summary(start, end),
        "periodDays": round(days, 1) if days else None,
        "total": len(rows),
        "rows": rows[first:last],
    })
