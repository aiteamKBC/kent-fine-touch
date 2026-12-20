"""Every API address (/api/...). The React interface is the only client, on
the same site, so the replies are shaped for its screens. Each address is a
view from the apps (accounts, catalog, commerce, files); the few helpers
below pick the view by method or by the request's "action".

Permissions, the Origin rule for changes and every check live in the views
themselves.
"""

import json

from django.http import JsonResponse
from django.urls import path, re_path
from django.views.decorators.csrf import csrf_exempt
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from accounts import api as accounts
from accounts import staff
from catalog import api as catalog_api
from catalog import customer_service, home_video, reviews, social_links, staff_catalog, storefront, whatsapp
from commerce import api as commerce
from commerce import bag, browser, browser_extra, history, messages, payment_api
from files import views as files

COLLECTIONS = ("office-sets", "accessories", "crystal")


def refused(status=403, **body):
    return JsonResponse({"error": "Unauthorized / غير مصرح", **body}, status=status)


def by_method(**views):
    """One address, a view for each method (GET=..., POST=...)."""

    @csrf_exempt
    def view(request, *args, **kwargs):
        target = views.get(request.method)
        if target is None:
            return JsonResponse({"error": "Method not allowed"}, status=405)
        return target(request, *args, **kwargs)

    return view


def as_method(method, target):
    """Calls a view written for another method (the browser POSTs where the
    API uses PUT)."""

    def view(request, *args, **kwargs):
        request.method = method
        return target(request, *args, **kwargs)

    return view


def json_body(request):
    try:
        data = json.loads(request.body or b"{}")
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}


# ---------- Adapters ----------
@csrf_exempt
def save_collection(request):
    """POST {collection, ids, expected}: the API's PUT collections/<key>."""
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed"}, status=405)
    data = json_body(request)
    if set(data) - {"collection", "ids", "expected"} or data.get("collection") not in COLLECTIONS:
        return JsonResponse({"error": "Invalid request / طلب غير صالح"}, status=400)
    return as_method("PUT", catalog_api.collection_detail)(request, key=data["collection"])


@csrf_exempt
def order_action(request, number):
    """GET an order; POST {action: status|paid|archive|delete, ...}."""
    if request.method == "GET":
        return commerce.staff_order(request, number=number)
    if request.method != "POST":
        return JsonResponse({"error": "Method not allowed"}, status=405)
    data = json_body(request)
    action = data.get("action")
    views = {
        "status": commerce.staff_order_status,
        "paid": commerce.staff_order_paid,
        "delete": commerce.staff_order_delete,
    }
    if action == "archive":
        return commerce.staff_order_archive(request, number=number)
    if action in views:
        return views[action](request, number=number)
    return refused()


@csrf_exempt
def customer_action(request, customer_id):
    """GET a customer; POST {action: "delete", confirm}."""
    if request.method == "GET":
        return commerce.staff_customer(request, customer_id=customer_id)
    if request.method == "POST" and json_body(request).get("action") == "delete":
        return commerce.staff_customer_delete(request, customer_id=customer_id)
    return refused()


@csrf_exempt
def revoke_invitation(request, pk):
    if request.method == "POST" and json_body(request).get("action") == "revoke":
        return staff.revoke(request, pk=pk)
    return refused()


HISTORY = {"transactions": history.transactions, "customers": history.customers, "products": history.products}


@csrf_exempt
def history_tab(request, tab):
    """A history tab, or every row as a CSV file with ?format=csv."""
    if tab not in HISTORY:
        return refused()
    if request.GET.get("format") == "csv":
        return browser_extra.history_csv(request, tab)
    return HISTORY[tab](request)


# Dashboard sections and the permission each needs (frontend/src/lib/permissions.ts).
OPERATIONS = {
    "orders": "orders:read",
    "payments": "payments:write",
    "customers": "customers:read",
    "messages": "customers:read",
    "history": "reports:read",
    "design": "design:write",
    "staff": "staff:write",
}


@api_view(["GET"])
@permission_classes([AllowAny])
def operation(request, name):
    """A section without its own address: whether this staff member may open
    it (the sections with data have their own addresses above)."""
    granted = getattr(request.user, "staff_permissions", None) or ()
    if name not in OPERATIONS or OPERATIONS[name] not in granted:
        return Response({"error": "Forbidden / غير مصرح"}, status=403)
    return Response({
        "preview": True,
        "scope": "full",
        "message": "Integration pending. No customer, order or payment data is connected. / التكامل غير متصل بعد.",
    })


@api_view(["GET"])
@permission_classes([AllowAny])
def public_catalog(request):
    """Every visible product as the storefront shows it."""
    from catalog import presentation as p
    from files.storage import media_index

    index = media_index()
    return Response({"products": [p.deliver(x, index) for x in storefront.public_products()]})


def no_store(target):
    """API replies are never cached, unless the view says otherwise."""

    @csrf_exempt
    def view(request, *args, **kwargs):
        response = target(request, *args, **kwargs)
        if not response.has_header("Cache-Control"):
            response["Cache-Control"] = "no-store"
        return response

    return view

_routes = [
    path("api/health", catalog_api.health),
    # Staff sign-in and the dashboard session
    path("api/staff/login", accounts.login),
    path("api/staff/logout", accounts.logout),
    path("api/staff/me", accounts.me),
    path("api/staff/session", accounts.renew_session),
    path("api/staff/password", staff.my_password),
    path("api/staff/profile", staff.my_profile),
    path("api/staff/invite/<str:token>", by_method(GET=staff.invitation, POST=staff.accept)),
    path("api/preview-session", accounts.preview),
    # Admin
    path("api/admin/products", by_method(GET=staff_catalog.catalog, POST=staff_catalog.save)),
    path("api/admin/collections", by_method(GET=staff_catalog.collections, POST=save_collection)),
    path("api/admin/media", files.upload),
    path("api/admin/orders", commerce.staff_orders),
    path("api/admin/orders/summary", bag.orders_summary),
    path("api/admin/orders/<int:number>", order_action),
    path("api/admin/payments", payment_api.staff_payments),
    path("api/admin/customers", commerce.staff_customers),
    path("api/admin/customers/<uuid:customer_id>", customer_action),
    path("api/admin/customers/<uuid:customer_id>/password", commerce.staff_customer_password),
    path("api/admin/messages", messages.staff_list),
    path("api/admin/messages/<int:pk>", messages.staff_message),
    path("api/admin/history/<str:tab>", history_tab),
    path("api/admin/staff", by_method(GET=staff.members, POST=staff.invite)),
    path("api/admin/staff/members/<int:pk>", staff.member),
    path("api/admin/staff/invitations/<int:pk>", revoke_invitation),
    path("api/admin/reviews", by_method(GET=reviews.reviews, POST=reviews.reviews, PUT=reviews.settings)),
    path("api/admin/reviews/<int:pk>", reviews.review),
    path("api/admin/reviews/<int:pk>/move", reviews.move),
    path("api/admin/home-video", by_method(
        GET=home_video.settings, PUT=home_video.settings, DELETE=home_video.settings, POST=home_video.upload)),
    path("api/admin/whatsapp", whatsapp.settings),
    path("api/admin/social-links", social_links.settings),
    path("api/admin/customer-service", customer_service.settings),
    path("api/admin/<str:name>", operation),
    # Store customers
    path("api/account/register", commerce.register),
    path("api/account/login", commerce.login),
    path("api/account/logout", browser.logout),
    path("api/account/me", commerce.me),
    path("api/account/session", browser.session),
    path("api/account/codes", commerce.email_codes_status),
    path("api/account/password", commerce.change_password),
    path("api/account/password/forgot", commerce.forgot_password),
    path("api/account/password/reset", commerce.reset_password),
    path("api/account/verify", commerce.verify_email),
    path("api/account/verify/resend", commerce.resend_verification),
    # Sign in with Google: Google sends the customer back to the callback,
    # the address registered in Google Cloud.
    path("api/account/google", commerce.google_status),
    path("api/account/google/start", browser.google_start),
    path("api/account/google/callback", browser.google_callback),
    path("api/account/google/pending", browser.google_pending),
    path("api/account/google/complete", browser.google_complete),
    path("api/account/addresses", commerce.addresses),
    path("api/account/addresses/<int:address_id>", commerce.address_detail),
    path("api/account/bag", bag.saved_bag),
    path("api/account/orders", commerce.my_orders),
    path("api/account/orders/items", storefront.order_items),
    path("api/account/orders/items/detail", storefront.order_item_detail),
    path("api/account/orders/<int:number>", commerce.my_order),
    path("api/checkout", commerce.checkout),
    path("api/checkout/options", commerce.checkout_options),
    path("api/checkout/guest", commerce.checkout_guest),
    path("api/orders/guest/<int:number>", commerce.guest_order_view),
    path("api/contact", messages.send),
    # Paymob: the addresses its dashboard is configured with (paymob_gateway.py).
    re_path(r"^api/paymob/return/(?P<number>\d{1,9})$", browser_extra.paymob_return),
    re_path(r"^api/paymob/resume/(?P<number>\d{1,9})$", browser_extra.paymob_resume),
    path("api/paymob/webhook", browser_extra.paymob_webhook),
    # Storefront (visible products only)
    path("api/catalog", public_catalog),
    path("api/catalog/items", storefront.cards_by_ids),
    path("api/storefront/catalog", storefront.catalog),
    path("api/storefront/home", storefront.home),
    path("api/storefront/products/<str:handle>", storefront.product),
    path("api/storefront/whatsapp", whatsapp.storefront_contact),
    path("api/storefront/customer-service", customer_service.storefront_contact),
    path("api/storefront/social-links", social_links.storefront_links),
    path("api/storefront/reviews", reviews.storefront_reviews),
    path("api/storefront/home-video", home_video.storefront_video),
]

urlpatterns = [
    type(route)(route.pattern, no_store(route.callback), route.default_args, route.name)
    for route in _routes
]
