import base64
import hashlib
import json
import re
import time
from decimal import Decimal
from unittest import mock
from urllib.parse import parse_qs, urlsplit

from django.core import mail
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from catalog.models import Product, Variant

from kent import browser_session as sessions
from kent.testing import SITE, ApiCalls

from .browser import PENDING_COOKIE
from .models import Address, Customer, Order


# Most tests run with emailed codes on and accept the test domains.
@override_settings(KENT_EMAIL_CODES=True, KENT_EXTRA_EMAIL_DOMAINS=("example.com", "example.org", "kent.test"))
class Api(ApiCalls, TestCase):
    """self.call(method, path, body, role=..., customer=...): see kent/testing.py."""

    def setUp(self):
        self.set = Product.objects.create(
            id="prd_set", handle="set", title_ar="طقم ليندا", title_en="Linda set",
            status="Active", category="office-sets",
            customization={"enabled": True, "name": True, "text": False, "logo": False,
                           "instructions": True, "limit": 20, "charge": 150,
                           "preparation": {"ar": "", "en": ""}},
        )
        self.brown = Variant.objects.create(
            id="v_brown", product=self.set, options=[{"name": "اللون", "value": "بني"}],
            price=Decimal("16500"), inventory=3, tracker="shopify", policy="deny",
        )
        self.untracked = Variant.objects.create(
            id="v_free", product=self.set, price=Decimal("16000"), inventory=0, tracker="", policy="deny",
        )
        hidden = Product.objects.create(id="prd_hidden", handle="hidden", title_ar="مخفي", status="Hidden", category="crystal")
        Variant.objects.create(id="v_hidden", product=hidden, price=100, inventory=5, tracker="local")

    def emailed_code(self, email):
        """The 6-digit code in the latest email to this address."""
        message = [m for m in mail.outbox if m.to == [email.strip().lower()]][-1]
        return re.search(r"\b\d{6}\b", message.body).group()

    def register(self, email="mohamed@example.com"):
        """Create an account and confirm its email with the emailed code."""
        r = self.call("post", "/api/account/register", {
            "email": email, "password": "Kent-Strong-Pass-2026", "firstName": "محمد", "lastName": "علي",
        })
        self.assertEqual(r.status_code, 202, r.content)
        r = self.call("post", "/api/account/verify", {
            "email": email, "code": self.emailed_code(email), "password": "Kent-Strong-Pass-2026",
        })
        self.assertEqual(r.status_code, 200, r.content)
        return r.json()["customer"]["id"]

    address = {"name": "محمد علي", "phone": "01000000000", "line1": "12 شارع التحرير",
               "city": "الدقي", "governorate": "الجيزة"}

    def order(self, customer, items, **extra):
        return self.call("post", "/api/checkout", {
            "items": items, "paymentMethod": "cod", "address": self.address, **extra,
        }, customer=customer)


class AccountTests(Api):
    def test_registration_checks_contact_format_before_creating_an_account(self):
        payload = {
            "email": "missing-domain@localhost", "firstName": "محمد",
            "password": "Kent-Strong-Pass-2026", "phone": "01234567",
        }
        response = self.call("post", "/api/account/register", payload)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"], {"email": "invalid", "phone": "invalid"})
        self.assertFalse(Customer.objects.exists())

        response = self.call("post", "/api/account/register", {
            **payload, "email": " Test.User+Store@example.com ", "phone": "+٢٠ (١٢) ٣٤٥٦-٧٨٩٠",
        })
        self.assertEqual(response.status_code, 202, response.content)
        self.assertEqual(response.json()["verification"]["email"], "test.user+store@example.com")
        customer = Customer.objects.get()
        self.assertEqual(customer.email, "test.user+store@example.com")
        self.assertEqual(customer.phone, "01234567890")
        self.assertFalse(customer.email_verified)

    def test_register_login_and_lockout(self):
        bad = self.call("post", "/api/account/register", {"email": "x", "password": "123", "firstName": ""})
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(set(bad.json()["fields"]), {"email", "firstName", "password"})
        cid = self.register()
        self.assertEqual(
            self.call("post", "/api/account/register", {
                "email": "MOHAMED@example.com", "password": "Another-Pass-2026", "firstName": "م"}).status_code,
            409,
        )
        stored = Customer.objects.get(pk=cid)
        self.assertNotIn("Kent-Strong-Pass-2026", stored.password)  # hashed
        ok = self.call("post", "/api/account/login", {"email": "Mohamed@Example.com", "password": "Kent-Strong-Pass-2026"})
        self.assertEqual(ok.json()["customer"]["id"], cid)
        unknown = self.call("post", "/api/account/login", {"email": "nobody@example.com", "password": "x"})
        wrong = self.call("post", "/api/account/login", {"email": "mohamed@example.com", "password": "nope"})
        # Same answer whether or not the account exists.
        self.assertEqual((unknown.status_code, unknown.json()["code"]), (wrong.status_code, wrong.json()["code"]))
        for _ in range(4):
            self.call("post", "/api/account/login", {"email": "mohamed@example.com", "password": "nope"})
        locked = self.call("post", "/api/account/login", {"email": "mohamed@example.com", "password": "Kent-Strong-Pass-2026"})
        self.assertEqual(locked.status_code, 429)

    def test_profile_and_addresses_are_private(self):
        a, b = self.register(), self.register("other@example.com")
        self.assertEqual(self.call("get", "/api/account/me").status_code, 401)
        r = self.call("post", "/api/account/addresses", self.address, customer=a)
        address_id = r.json()["addresses"][0]["id"]
        self.assertTrue(r.json()["addresses"][0]["isDefault"])
        # Another customer cannot touch it.
        self.assertEqual(self.call("delete", f"/api/account/addresses/{address_id}", customer=b).status_code, 404)
        self.assertEqual(self.call("post", "/api/account/addresses", {"name": "x"}, customer=a).status_code, 400)
        bad_address = {**self.address, "phone": "01234567"}
        for method, path in (
            ("post", "/api/account/addresses"),
            ("put", f"/api/account/addresses/{address_id}"),
        ):
            response = self.call(method, path, bad_address, customer=a)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["fields"]["phone"], "invalid")
        self.assertEqual(Address.objects.get(pk=address_id).phone, self.address["phone"])
        bad = self.call("put", "/api/account/me", {"firstName": "محمود", "phone": "0111"}, customer=a)
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(bad.json()["fields"], {"phone": "invalid"})
        r = self.call("put", "/api/account/me", {"firstName": "محمود", "phone": "0020 11 2345 6789"}, customer=a)
        self.assertEqual(r.json()["customer"]["firstName"], "محمود")
        self.assertEqual(r.json()["customer"]["phone"], "01123456789")


class CheckoutTests(Api):
    def test_checkout_rejects_missing_short_and_legacy_mobile_numbers(self):
        cid = self.register()
        legacy = Address.objects.create(customer_id=cid, **{**self.address, "phone": "01234567"})
        items = [{"variantId": "v_brown", "quantity": 1}]
        for address, expected in (
            ({"addressId": legacy.id}, "invalid"),
            ({**self.address, "phone": "01234567"}, "invalid"),
            ({**self.address, "phone": None}, "required"),
        ):
            response = self.order(cid, items, address=address, saveAddress=True)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["fields"], {"phone": expected})
        self.assertFalse(Order.objects.exists())
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)
        self.assertEqual(Address.objects.get(pk=legacy.id).phone, "01234567")

        response = self.order(cid, items, address={**self.address, "phone": "+20 10 1234 5678"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["order"]["shippingAddress"]["phone"], "01012345678")

    def test_prices_come_from_the_database_and_stock_is_taken(self):
        cid = self.register()
        r = self.order(cid, [
            {"variantId": "v_brown", "quantity": 2, "personalization": {"name": "Kent A"}, "price": 1},
            {"variantId": "v_free", "quantity": 1},
        ], saveAddress=True)
        self.assertEqual(r.status_code, 201, r.content)
        order = r.json()["order"]
        self.assertEqual(order["number"], 1001)
        self.assertEqual(order["subtotal"], 16500 * 2 + 16000)
        # Personalization is free, even when a product still stores a charge.
        self.assertEqual(order["customizationTotal"], 0)
        self.assertEqual(order["items"][0]["customizationCharge"], 0)
        self.assertEqual(order["total"], 16500 * 2 + 16000)
        self.assertNotIn("shipping", order)
        self.assertEqual(order["items"][0]["customization"], {"name": "Kent A"})
        self.assertEqual(order["items"][0]["title"]["ar"], "طقم ليندا")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 1)
        self.untracked.refresh_from_db()
        self.assertEqual(self.untracked.inventory, 0)  # untracked: unchanged
        self.assertEqual(Customer.objects.get(pk=cid).addresses.count(), 1)

        # Not enough stock left, across lines of the same variant.
        r = self.order(cid, [{"variantId": "v_brown", "quantity": 1}, {"variantId": "v_brown", "quantity": 1}])
        self.assertEqual((r.status_code, r.json()["code"], r.json()["available"]), (409, "stock", 1))
        self.assertEqual(Order.objects.count(), 1)

    def test_stock_changes_refresh_cached_catalogs(self):
        cid = self.register()
        def brown_stock():
            products = self.call("get", "/api/catalog").json()["products"]
            return next(v for p in products for v in p["variants"] if v["id"] == "v_brown")["inventory"]

        self.assertEqual(brown_stock(), 3)  # the storefront cache is now filled
        self.order(cid, [{"variantId": "v_brown", "quantity": 1}])
        self.assertEqual(brown_stock(), 2)

    # Eight refused tries from one address: more than the hourly order limit
    # (kent.test_throttle), which this test is not about.
    @override_settings(KENT_RATE_LIMITS=False)
    def test_refusals(self):
        cid = self.register()
        cases = [
            ([{"variantId": "v_hidden", "quantity": 1}], {}, "unavailable"),
            ([{"variantId": "missing", "quantity": 1}], {}, "unavailable"),
            ([{"variantId": "v_brown", "quantity": 0}], {}, "quantity"),
            ([], {}, "cart"),
            ([{"variantId": "v_brown", "quantity": 1, "personalization": {"text": "x"}}], {}, "personalization"),
            ([{"variantId": "v_brown", "quantity": 1, "personalization": {"name": "x" * 21}}], {}, "personalization"),
            ([{"variantId": "v_brown", "quantity": 1}], {"paymentMethod": "visa"}, "payment"),
            ([{"variantId": "v_brown", "quantity": 1}], {"address": {"name": "x"}}, "address"),
        ]
        for items, extra, code in cases:
            r = self.order(cid, items, **extra)
            self.assertEqual(r.json().get("code"), code, (items, extra, r.content))
        self.assertEqual(Order.objects.count(), 0)
        # No customer, no order.
        self.assertEqual(self.order(None, [{"variantId": "v_brown", "quantity": 1}]).status_code, 401)

    def test_repeated_submission_returns_the_same_order(self):
        cid = self.register()
        items = [{"variantId": "v_brown", "quantity": 1}]
        first = self.order(cid, items, idempotencyKey="abc-123")
        again = self.order(cid, items, idempotencyKey="abc-123")
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["order"]["number"], again.json()["order"]["number"])
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)

    def test_customers_only_see_their_own_orders(self):
        a, b = self.register(), self.register("other@example.com")
        number = self.order(a, [{"variantId": "v_free", "quantity": 1}]).json()["order"]["number"]
        self.assertEqual(len(self.call("get", "/api/account/orders", customer=a).json()["orders"]), 1)
        self.assertEqual(self.call("get", "/api/account/orders", customer=b).json()["orders"], [])
        self.assertEqual(self.call("get", f"/api/account/orders/{number}", customer=b).status_code, 404)
        # Customers never reach staff endpoints.
        self.assertEqual(self.call("get", "/api/admin/orders", customer=a).status_code, 403)
        self.assertEqual(self.call("get", "/api/admin/customers", customer=a).status_code, 403)


class CustomerOrderTests(Api):
    def change(self, cid, order, **payload):
        return self.call(
            "post", f"/api/account/orders/{order['number']}",
            {"version": order["version"], **payload}, customer=cid,
        )

    def test_customer_edits_delivery_and_items_then_cancels_once(self):
        cid, other = self.register(), self.register("other@example.com")
        order = self.order(cid, [
            {"variantId": "v_brown", "quantity": 1, "personalization": {"name": "Test"}},
            {"variantId": "v_free", "quantity": 1},
        ], saveAddress=True).json()["order"]
        self.assertEqual(order["selfService"], {"edit": True, "cancel": True})
        address = {**self.address, "phone": "+20 12 3456 7890", "city": "طنطا"}
        self.assertEqual(self.change(other, order, action="edit", address=address).status_code, 404)
        invalid = self.change(cid, order, action="edit", address={**address, "phone": "01234567"})
        self.assertEqual(invalid.json()["fields"], {"phone": "invalid"})
        result = self.change(cid, order, action="edit", address=address)
        self.assertEqual(result.status_code, 200, result.content)
        edited = result.json()["order"]
        self.assertEqual(edited["shippingAddress"]["phone"], "01234567890")
        stored = Order.objects.get(number=order["number"])
        self.assertEqual(stored.contact["phone"], "01234567890")
        self.assertEqual(Customer.objects.get(pk=cid).addresses.get().phone, self.address["phone"])
        stale = self.change(cid, order, action="edit", address=self.address)
        self.assertEqual((stale.status_code, stale.json()["code"]), (409, "order_changed"))

        item_id = order["items"][0]["id"]
        self.brown.price = Decimal("20000")
        self.brown.save(update_fields=["price"])
        extra = Variant.objects.create(
            id="v_extra", product=self.set, price=750, inventory=1, tracker="local",
        )
        bad = self.change(cid, edited, action="edit", items=[
            {"id": item_id, "quantity": 2}, {"variantId": extra.id, "quantity": 2},
        ])
        self.assertEqual((bad.status_code, bad.json()["code"]), (409, "stock"))
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)
        self.assertEqual(stored.items.count(), 2)

        result = self.change(cid, edited, action="edit", items=[
            {"id": item_id, "quantity": 2}, {"variantId": extra.id, "quantity": 1, "unitPrice": 1},
        ])
        self.assertEqual(result.status_code, 200, result.content)
        amended = result.json()["order"]
        # The bought unit keeps its price; the unit added after the price
        # rose is a line of its own at the new price, same personalization.
        self.assertEqual([(line["variantId"], line["quantity"], line["unitPrice"]) for line in amended["items"]],
                         [("v_brown", 1, 16500), ("v_brown", 1, 20000), ("v_extra", 1, 750)])
        self.assertEqual([line["customization"] for line in amended["items"][:2]], [{"name": "Test"}] * 2)
        self.assertEqual(amended["total"], 37250)
        # Shown to the customer before editing: the price an added unit costs.
        self.assertEqual(amended["items"][0]["currentPrice"], 20000)
        self.assertEqual(stored.payments.get().amount, Decimal("37250"))
        # Same price: a quantity change stays on the one line.
        same = self.change(cid, amended, action="edit", items=[
            {"id": amended["items"][0]["id"], "quantity": 1},
            {"id": amended["items"][1]["id"], "quantity": 2},
            {"id": amended["items"][2]["id"], "quantity": 1},
        ])
        self.assertEqual(same.status_code, 200, same.content)
        amended = same.json()["order"]
        self.assertEqual([line["quantity"] for line in amended["items"]], [1, 2, 1])
        self.assertEqual(amended["total"], 57250)
        self.assertEqual(self.change(cid, amended, action="edit", items=[]).status_code, 400)

        staff_path = f"/api/admin/orders/{order['number']}"
        stale_staff = self.call("post", staff_path, {"action": "status", "status": "confirmed", "version": order["version"]}, role="ADMIN")
        self.assertEqual((stale_staff.status_code, stale_staff.json()["code"]), (409, "order_changed"))
        self.assertEqual(self.call("post", staff_path, {"action": "status", "status": "confirmed", "version": amended["version"]}, role="ADMIN").status_code, 200)
        latest = self.call("get", f"/api/account/orders/{order['number']}", customer=cid).json()["order"]
        # Confirmed is before shipping: still editable.
        self.assertEqual(latest["selfService"], {"edit": True, "cancel": True})
        unchanged = self.change(cid, latest, action="edit", address=address)
        self.assertEqual(unchanged.status_code, 200, unchanged.content)
        latest = unchanged.json()["order"]
        self.assertEqual(self.change(cid, latest, action="cancel").json()["order"]["status"], "cancelled")
        self.assertEqual(self.change(cid, latest, action="cancel").status_code, 200)
        self.brown.refresh_from_db()
        extra.refresh_from_db()
        self.assertEqual((self.brown.inventory, extra.inventory), (3, 1))
        self.assertEqual(list(stored.events.values_list("kind", flat=True)),
                         ["placed", "delivery_edited", "items_edited", "items_edited", "status", "status"])

    def test_customer_may_edit_while_the_order_is_prepared(self):
        cid = self.register()
        order = self.order(cid, [{"variantId": "v_free", "quantity": 1}]).json()["order"]
        Order.objects.filter(number=order["number"]).update(status=Order.Status.PREPARING)
        latest = self.call("get", f"/api/account/orders/{order['number']}", customer=cid).json()["order"]
        self.assertEqual(latest["selfService"], {"edit": True, "cancel": True})
        edited = self.change(cid, latest, action="edit", address={**self.address, "line1": "12 New Street"})
        self.assertEqual(edited.status_code, 200, edited.content)
        self.assertEqual(edited.json()["order"]["shippingAddress"]["line1"], "12 New Street")
        cancelled = self.change(cid, edited.json()["order"], action="cancel")
        self.assertEqual(cancelled.json()["order"]["status"], "cancelled")

    def test_customer_actions_stop_once_shipped_or_paid(self):
        cid = self.register()
        for status in (Order.Status.SHIPPED, Order.Status.DELIVERED, Order.Status.PENDING):
            with self.subTest(status=status):
                order = self.order(cid, [{"variantId": "v_free", "quantity": 1}]).json()["order"]
                Order.objects.filter(number=order["number"]).update(
                    status=status, payment_status="paid" if status == Order.Status.PENDING else "unpaid",
                )
                for action in ("edit", "cancel"):
                    response = self.change(cid, order, action=action, address=self.address)
                    self.assertEqual((response.status_code, response.json()["code"]), (409, "order_locked"))


class StaffTests(Api):
    def test_lifecycle_restock_payment_and_customer_history(self):
        cid = self.register()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 2}]).json()["order"]["number"]
        path = f"/api/admin/orders/{number}"
        self.assertEqual(self.call("post", path, {"action": "status", "status": "shipped"}, role="ADMIN").status_code, 409)
        for status in ("confirmed", "preparing", "shipped", "delivered"):
            r = self.call("post", path, {"action": "status", "status": status}, role="ADMIN")
            self.assertEqual(r.status_code, 200, r.content)
        r = self.call("post", path, {"action": "paid", "reference": "COD-1"}, role="SUPER_ADMIN")
        self.assertEqual(r.json()["order"]["paymentStatus"], "paid")
        self.assertEqual(self.call("post", path, {"action": "paid"}, role="ADMIN").status_code, 409)
        detail = self.call("get", path, role="ADMIN").json()["order"]
        self.assertEqual(
            [(e["kind"], e["after"]) for e in detail["events"]],
            [("placed", "pending"), ("status", "confirmed"), ("status", "preparing"),
             ("status", "shipped"), ("status", "delivered"), ("payment", "paid")],
        )
        self.assertEqual(detail["contact"]["email"], "mohamed@example.com")

        # Cancelling puts the stock back.
        second = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]["number"]
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 0)
        self.call("post", f"/api/admin/orders/{second}", {"action": "status", "status": "cancelled"}, role="ADMIN")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 1)

        listing = self.call("get", "/api/admin/orders?status=cancelled", role="ADMIN").json()
        self.assertEqual([o["number"] for o in listing["orders"]], [second])
        self.assertEqual(listing["statusCounts"], {"delivered": 1, "cancelled": 1})
        self.assertEqual(self.call("get", f"/api/admin/orders?q=%23{number}", role="ADMIN").json()["total"], 1)

        # Customer history counts only orders that were not cancelled.
        row = self.call("get", "/api/admin/customers", role="ADMIN").json()["customers"][0]
        self.assertEqual((row["orders"], row["units"], row["spent"]), (1, 2, 33000))
        detail = self.call("get", f"/api/admin/customers/{cid}", role="ADMIN").json()
        self.assertEqual(len(detail["orders"]), 2)

    def test_editing_a_product_keeps_its_orders_linked_so_cancelling_restocks(self):
        from catalog.records import save_record, to_record
        from catalog.api import products_queryset
        cid = self.register()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 2}]).json()["order"]["number"]
        record = to_record(products_queryset().get(pk="prd_set"), source="none")
        record["title"]["ar"] = "طقم ليندا الجديد"
        save_record(record, edited=True)
        item = Order.objects.get(number=number).items.get()
        self.assertEqual(item.variant_id, "v_brown")
        self.call("post", f"/api/admin/orders/{number}", {"action": "status", "status": "cancelled"}, role="ADMIN")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)

        # A variant left out of the record is still removed.
        record["variants"] = [v for v in record["variants"] if v["id"] != "v_free"]
        save_record(record, edited=True)
        self.assertEqual(list(self.set.variants.values_list("pk", flat=True)), ["v_brown"])

    def test_super_admin_deleting_an_open_order_cancels_it_once(self):
        cid = self.register()
        items = [{"variantId": "v_brown", "quantity": 1}]
        pending = self.order(cid, items).json()["order"]["number"]
        paid = self.order(cid, items).json()["order"]["number"]
        kept = self.order(cid, [{"variantId": "v_free", "quantity": 1}]).json()["order"]["number"]
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 1)
        # A confirmed order that was already paid: payments must stay as recorded.
        self.assertEqual(self.call("post", f"/api/admin/orders/{paid}", {"action": "status", "status": "confirmed"}, role="ADMIN").status_code, 200)
        self.assertEqual(self.call("post", f"/api/admin/orders/{paid}", {"action": "paid", "reference": "PAY-1"}, role="ADMIN").status_code, 200)
        paid_before = self.call("get", f"/api/admin/orders/{paid}", role="ADMIN").json()["order"]["payments"]

        path = f"/api/admin/orders/{pending}"
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": True}, customer=cid).status_code, 403)
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": True}, role="ADMIN").status_code, 403)
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": "true"}, role="SUPER_ADMIN").status_code, 400)
        self.assertEqual(self.call("get", path, role="ADMIN").json()["order"]["status"], "pending")

        for _ in range(2):  # a repeated delete changes nothing more
            response = self.call("post", path, {"action": "delete", "confirm": True}, role="SUPER_ADMIN")
            self.assertEqual(response.status_code, 200, response.content)
            self.assertEqual(response.json()["order"]["status"], "cancelled")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)  # released exactly once
        detail = self.call("get", path, role="ADMIN").json()["order"]
        self.assertEqual([e["kind"] for e in detail["events"]], ["placed", "status", "staff_deleted"])
        self.assertEqual((detail["events"][1]["after"], detail["events"][1]["role"]), ("cancelled", "SUPER_ADMIN"))

        deleted_paid = self.call("post", f"/api/admin/orders/{paid}", {"action": "delete", "confirm": True}, role="SUPER_ADMIN")
        self.assertEqual(deleted_paid.status_code, 200, deleted_paid.content)
        after_paid = deleted_paid.json()["order"]
        self.assertEqual((after_paid["status"], after_paid["paymentStatus"]), ("cancelled", "paid"))
        self.assertEqual(after_paid["payments"], paid_before)
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)

        # Staff list, badge and sales figures.
        listing = self.call("get", "/api/admin/orders", role="ADMIN").json()
        self.assertEqual([o["number"] for o in listing["orders"]], [kept])
        self.assertEqual(listing["statusCounts"], {"pending": 1})
        self.assertEqual(self.call("get", "/api/admin/orders/summary", role="ADMIN").json()["pending"], 1)
        history = self.call("get", "/api/admin/history/transactions", role="ADMIN").json()
        counted = {row["order"]: row["counted"] for row in history["rows"]}
        self.assertEqual((counted[pending], counted[paid], counted[kept]), (False, False, True))

        # The customer sees it cancelled by the store and cannot act on it.
        mine = self.call("get", f"/api/account/orders/{pending}", customer=cid).json()["order"]
        self.assertEqual((mine["status"], mine["cancelledBy"]), ("cancelled", "store"))
        self.assertEqual(mine["selfService"], {"edit": False, "cancel": False})
        self.assertNotIn("events", mine)
        for action in ("cancel", "edit"):
            refused = self.call("post", f"/api/account/orders/{pending}",
                                {"action": action, "version": mine["version"], "address": self.address}, customer=cid)
            self.assertEqual((refused.status_code, refused.json()["code"]), (409, "order_locked"))
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)
        self.assertTrue(Customer.objects.filter(pk=cid, is_active=True).exists())

    def test_shipped_delivered_and_returned_orders_cannot_be_deleted(self):
        cid = self.register()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]["number"]
        path = f"/api/admin/orders/{number}"
        for status in ("confirmed", "preparing", "shipped", "delivered", "returned"):
            self.assertEqual(self.call("post", path, {"action": "status", "status": status}, role="ADMIN").status_code, 200)
            if status not in ("shipped", "delivered", "returned"):
                continue
            with self.subTest(status=status):
                refused = self.call("post", path, {"action": "delete", "confirm": True}, role="SUPER_ADMIN")
                self.assertEqual((refused.status_code, refused.json()["code"]), (409, "not_deletable"))
                order = self.call("get", path, role="ADMIN").json()["order"]
                self.assertEqual(order["status"], status)
                self.assertNotIn("staff_deleted", [e["kind"] for e in order["events"]])
        self.assertEqual(self.call("get", "/api/admin/orders", role="ADMIN").json()["total"], 1)

    def test_finished_orders_are_archived_and_restored_without_changing_sales(self):
        cid = self.register()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]["number"]
        path = f"/api/admin/orders/{number}"
        # Open orders cannot be archived; only Super Admin may archive.
        refused = self.call("post", path, {"action": "archive", "archive": True}, role="SUPER_ADMIN")
        self.assertEqual((refused.status_code, refused.json()["code"]), (409, "not_archivable"))
        for status in ("confirmed", "preparing", "shipped", "delivered"):
            self.call("post", path, {"action": "status", "status": status}, role="ADMIN")
        self.assertEqual(self.call("post", path, {"action": "archive", "archive": True}, role="ADMIN").status_code, 403)
        # A non-boolean "archive" is refused (the router accepts only true/false).
        self.assertEqual(self.call("post", path, {"action": "archive", "archive": "yes"}, role="SUPER_ADMIN").status_code, 400)
        self.assertFalse(self.call("get", path, role="ADMIN").json()["order"]["archived"])
        archived = self.call("post", path, {"action": "archive", "archive": True}, role="SUPER_ADMIN")
        self.assertEqual(archived.status_code, 200)
        self.assertTrue(archived.json()["order"]["archived"])
        # Archiving twice records it once.
        self.call("post", path, {"action": "archive", "archive": True}, role="SUPER_ADMIN")
        listing = self.call("get", "/api/admin/orders", role="ADMIN").json()
        self.assertEqual((listing["total"], listing["archivedCount"], listing["statusCounts"]), (0, 1, {}))
        archive = self.call("get", "/api/admin/orders?archived=1", role="ADMIN").json()
        self.assertEqual([o["number"] for o in archive["orders"]], [number])
        events = [e["kind"] for e in archive["orders"][0]["events"]]
        self.assertEqual(events.count("staff_archived"), 1)
        # Nothing else changes: status, payment and the customer's own view.
        order = archive["orders"][0]
        self.assertEqual(order["status"], "delivered")
        mine = self.call("get", f"/api/account/orders/{number}", customer=cid)
        self.assertEqual(mine.status_code, 200)
        self.assertEqual(mine.json()["order"]["status"], "delivered")
        restored = self.call("post", path, {"action": "archive", "archive": False}, role="SUPER_ADMIN")
        self.assertFalse(restored.json()["order"]["archived"])
        listing = self.call("get", "/api/admin/orders", role="ADMIN").json()
        self.assertEqual((listing["total"], listing["archivedCount"]), (1, 0))

    def test_a_customer_cancelling_twice_is_harmless_and_marked_as_theirs(self):
        cid = self.register()
        order = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]
        path = f"/api/account/orders/{order['number']}"
        first = self.call("post", path, {"action": "cancel", "version": order["version"]}, customer=cid)
        self.assertEqual(first.json()["order"]["cancelledBy"], "customer")
        # Staff see who cancelled it too, in the list and the order itself.
        listed = self.call("get", "/api/admin/orders", role="ADMIN").json()["orders"]
        self.assertEqual(next(o for o in listed if o["number"] == order["number"])["cancelledBy"], "customer")
        staff_view = self.call("get", f"/api/admin/orders/{order['number']}", role="ADMIN").json()["order"]
        self.assertEqual(staff_view["cancelledBy"], "customer")
        again = self.call("post", path, {"action": "cancel", "version": order["version"]}, customer=cid)
        self.assertEqual(again.status_code, 200)
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)

    def test_customers_remove_only_cancelled_orders_from_their_list(self):
        cid = self.register()
        items = [{"variantId": "v_brown", "quantity": 1}]
        open_order = self.order(cid, items).json()["order"]
        gone = self.order(cid, items).json()["order"]
        path = f"/api/account/orders/{gone['number']}"
        refused = self.call("post", f"/api/account/orders/{open_order['number']}",
                            {"action": "hide"}, customer=cid)
        self.assertEqual((refused.status_code, refused.json()["code"]), (409, "order_locked"))
        self.call("post", path, {"action": "cancel", "version": gone["version"]}, customer=cid)
        self.brown.refresh_from_db()
        stock = self.brown.inventory
        for _ in range(2):  # repeating is harmless
            hidden = self.call("post", path, {"action": "hide"}, customer=cid)
            self.assertEqual((hidden.status_code, hidden.json()), (200, {"hidden": True}))
        other = self.register("other@example.com")
        self.assertEqual(self.call("post", path, {"action": "hide"}, customer=other).status_code, 404)
        mine = self.call("get", "/api/account/orders", customer=cid).json()["orders"]
        self.assertEqual([o["number"] for o in mine], [open_order["number"]])
        self.assertEqual(self.call("get", path, customer=cid).status_code, 404)
        # The store still has the order, its history and its sales record.
        staff = self.call("get", f"/api/admin/orders/{gone['number']}", role="ADMIN").json()["order"]
        self.assertEqual(staff["status"], "cancelled")
        self.assertEqual([e["kind"] for e in staff["events"]].count("customer_hidden"), 1)
        self.assertIn(gone["number"], [o["number"] for o in self.call("get", "/api/admin/orders", role="ADMIN").json()["orders"]])
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, stock)

    def test_repair_cancels_orders_that_were_only_hidden(self):
        from io import StringIO

        from django.core.management import call_command

        from .services import ORDER_DELETED, event

        cid = self.register()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 2}]).json()["order"]["number"]
        order = Order.objects.get(number=number)
        # The old behaviour: a deletion event on an order left pending.
        event(order, ORDER_DELETED, actor="staff:aslam", role="SUPER_ADMIN")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 1)
        report = StringIO()
        call_command("repair_deleted_orders", stdout=report)
        self.assertIn("would be cancelled", report.getvalue())
        self.assertEqual(Order.objects.get(number=number).status, "pending")
        for _ in range(2):
            call_command("repair_deleted_orders", apply=True, stdout=StringIO())
        order.refresh_from_db()
        self.brown.refresh_from_db()
        self.assertEqual((order.status, self.brown.inventory), ("cancelled", 3))
        cancel = order.events.get(kind="status")
        self.assertEqual((cancel.actor, cancel.role), ("staff:aslam", "SUPER_ADMIN"))
        mine = self.call("get", f"/api/account/orders/{number}", customer=cid).json()["order"]
        self.assertEqual(mine["cancelledBy"], "store")
        history = self.call("get", "/api/admin/history/transactions", role="ADMIN").json()
        self.assertFalse(any(row["counted"] for row in history["rows"] if row["order"] == number))

    def test_staff_permissions(self):
        self.assertEqual(self.call("get", "/api/admin/orders").status_code, 403)
        self.assertEqual(self.call("get", "/api/admin/orders", role="ADMIN").status_code, 200)
        self.assertEqual(self.call("get", "/api/admin/customers", role="SUPER_ADMIN").status_code, 200)
        self.assertEqual(self.call("post", "/api/admin/orders/1", {"action": "status", "status": "confirmed"}).status_code, 403)


class OrderListQueryTests(Api):
    def test_the_list_takes_the_same_queries_however_long_it_is(self):
        def queries():
            with CaptureQueriesContext(connection) as captured:
                r = self.call("get", "/api/admin/orders", role="ADMIN")
            self.assertEqual(r.status_code, 200)
            self.assertFalse([q for q in captured.captured_queries if '"catalog_product"."source"' in q["sql"]])
            return r.json()["total"], len(captured)

        customer = self.register()
        Variant.objects.filter(pk="v_brown").update(inventory=10)
        self.assertEqual(self.order(customer, [{"variantId": "v_brown", "quantity": 1}]).status_code, 201)
        queries()  # creates the test staff account
        one, few = queries()
        for _ in range(3):
            # Reviewed by staff, so the open-orders cap does not apply.
            Order.objects.update(status=Order.Status.CONFIRMED)
            self.assertEqual(self.order(customer, [{"variantId": "v_brown", "quantity": 1}]).status_code, 201)
        four, many = queries()
        self.assertEqual((one, four), (1, 4))
        self.assertEqual(few, many)


class HistoryTests(Api):
    def test_history_counts_real_orders_only(self):
        mohamed, saeed = self.register(), self.register("saeed@example.com")
        Variant.objects.filter(pk="v_brown").update(inventory=50)
        self.order(mohamed, [{"variantId": "v_brown", "quantity": 2}])
        self.order(mohamed, [{"variantId": "v_free", "quantity": 1}, {"variantId": "v_brown", "quantity": 1}])
        cancelled = self.order(saeed, [{"variantId": "v_brown", "quantity": 5}]).json()["order"]["number"]
        self.call("post", f"/api/admin/orders/{cancelled}", {"action": "status", "status": "cancelled"}, role="ADMIN")
        self.order(saeed, [{"variantId": "v_free", "quantity": 1}])

        # Transactions: every line, cancelled ones flagged and not counted.
        t = self.call("get", "/api/admin/history/transactions", role="ADMIN").json()
        self.assertEqual(t["total"], 5)
        self.assertEqual(sum(1 for r in t["rows"] if not r["counted"]), 1)
        self.assertEqual(t["summary"], {
            "orders": 3, "units": 5, "revenue": 16500 * 3 + 16000 * 2,
            "customers": 2, "averageOrder": round((16500 * 3 + 16000 * 2) / 3, 2), "excludedOrders": 1,
        })
        self.assertEqual(
            self.call("get", "/api/admin/history/transactions?q=" + "سعيد".encode().hex(), role="ADMIN").status_code, 200
        )

        # Customers: who bought what.
        c = self.call("get", "/api/admin/history/customers", role="ADMIN").json()["rows"]
        self.assertEqual([r["email"] for r in c], ["mohamed@example.com", "saeed@example.com"])
        top = c[0]
        self.assertEqual((top["orders"], top["units"], top["spent"], top["repeat"], top["active"]), (2, 4, 16500 * 3 + 16000, True, True))
        self.assertEqual([(p["productId"], p["units"]) for p in top["products"]], [("prd_set", 4)])
        self.assertEqual(c[1]["units"], 1)  # the cancelled 5 are not counted

        # Products: best sellers first, unsold products listed, stock cover.
        p = self.call("get", "/api/admin/history/products", role="ADMIN").json()
        rows = {r["productId"]: r for r in p["rows"]}
        self.assertEqual(rows["prd_set"]["units"], 5)
        self.assertEqual(rows["prd_set"]["orders"], 3)
        self.assertEqual(rows["prd_set"]["customers"], 2)
        self.assertEqual(rows["prd_set"]["stock"], 47)  # 50 - 3 (cancelled 5 returned)
        self.assertIsNotNone(rows["prd_set"]["stockCoverDays"])
        self.assertEqual(rows["prd_hidden"]["units"], 0)
        self.assertEqual(p["rows"][0]["productId"], "prd_set")
        self.assertEqual([r["productId"] for r in self.call("get", "/api/admin/history/products?sold=1", role="ADMIN").json()["rows"]], ["prd_set"])

        # Periods: a window before any order is empty.
        empty = self.call("get", "/api/admin/history/products?from=2020-01-01&to=2020-01-31&sold=1", role="ADMIN").json()
        self.assertEqual((empty["rows"], empty["summary"]["orders"]), ([], 0))

    def test_history_permissions(self):
        for tab in ("transactions", "customers", "products"):
            self.assertEqual(self.call("get", f"/api/admin/history/{tab}").status_code, 403)
            self.assertEqual(self.call("get", f"/api/admin/history/{tab}", customer=self.register(f"{tab}@example.com")).status_code, 403)
            self.assertEqual(self.call("get", f"/api/admin/history/{tab}", role="ADMIN").status_code, 200)


class SavedBagTests(Api):
    line = {"key": '["prd_set","v_brown",[]]', "productId": "prd_set", "variantId": "v_brown",
            "quantity": 2, "personalization": {}}

    def test_bag_follows_the_account_and_is_private(self):
        a, b = self.register(), self.register("other@example.com")
        empty = self.call("get", "/api/account/bag", customer=a).json()
        self.assertEqual((empty["cart"], empty["wishlist"]), ([], []))
        saved = self.call("put", "/api/account/bag",
                          {"cart": [self.line], "wishlist": ["prd_set", "prd_set", "prd_x"]}, customer=a)
        self.assertEqual(saved.json()["wishlist"], ["prd_set", "prd_x"])
        self.assertEqual(self.call("get", "/api/account/bag", customer=a).json()["cart"], [self.line])
        self.assertEqual(self.call("get", "/api/account/bag", customer=b).json()["cart"], [])
        self.assertEqual(self.call("get", "/api/account/bag").status_code, 401)
        for bad in (
            {"cart": [{**self.line, "quantity": 0}], "wishlist": []},
            {"cart": [{**self.line, "personalization": {"price": "1"}}], "wishlist": []},
            {"cart": [self.line, self.line], "wishlist": []},
            {"cart": "x", "wishlist": []},
            {"cart": [], "wishlist": [1]},
        ):
            self.assertEqual(self.call("put", "/api/account/bag", bad, customer=a).status_code, 400, bad)
        huge = {"cart": [{**self.line, "personalization": {"logo": "x" * (2 * 1024 * 1024 + 50000)}}], "wishlist": []}
        self.assertEqual(self.call("put", "/api/account/bag", huge, customer=a).status_code, 413)

    def test_order_summary_for_alerts(self):
        self.assertEqual(self.call("get", "/api/admin/orders/summary", role="ADMIN").json(), {"pending": 0, "latestNumber": None})
        cid = self.register()
        n = self.order(cid, [{"variantId": "v_free", "quantity": 1}]).json()["order"]["number"]
        self.assertEqual(self.call("get", "/api/admin/orders/summary", role="ADMIN").json(), {"pending": 1, "latestNumber": n})
        self.call("post", f"/api/admin/orders/{n}", {"action": "status", "status": "confirmed"}, role="ADMIN")
        self.assertEqual(self.call("get", "/api/admin/orders/summary", role="ADMIN").json()["pending"], 0)
        self.assertEqual(self.call("get", "/api/admin/orders/summary", customer=cid).status_code, 403)


def fake_id_token(**claims):
    body = {"iss": "https://accounts.google.com", "aud": "client-test", "exp": time.time() + 600,
            "nonce": "n-1", "sub": "g-100", "email": "Mona@Gmail.com", "email_verified": True,
            "given_name": "منى", "family_name": "حسن", **claims}
    part = lambda value: base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
    return f"{part({'alg': 'RS256'})}.{part(body)}.signature"


@override_settings(GOOGLE_CLIENT_ID="client-test", GOOGLE_CLIENT_SECRET="secret-test")
class GoogleSignInTests(Api):
    """The browser's Google sign-in: /start sends it to Google, Google sends
    it back to /callback, and a password step (when needed) reads the
    pending Google account from its cookie. Google's token endpoint is mocked."""

    def begin(self):
        """Clicks "Continue with Google": Google's address and its query."""
        self.client.cookies.clear()
        r = self.client.get("/api/account/google/start")
        self.assertEqual(r.status_code, 302)
        return r["Location"], {k: v[0] for k, v in parse_qs(urlsplit(r["Location"]).query).items()}

    def callback(self, **claims):
        """A whole round trip to Google, which answers with these claims.
        Returns where the browser is sent, and the mocked token request."""
        _, query = self.begin()
        token = fake_id_token(**{"nonce": query["nonce"], **claims})
        with mock.patch("commerce.google.post_token", return_value={"id_token": token}) as post:
            r = self.client.get("/api/account/google/callback", {"state": query["state"], "code": "code-1"})
        self.assertEqual(r.status_code, 302)
        return r["Location"], post

    def signed_in_as(self):
        """The customer this browser is now signed in as."""
        r = self.client.get("/api/account/me")
        return r.json()["customer"]["id"] if r.status_code == 200 else None

    def pending(self):
        return self.client.get("/api/account/google/pending")

    def complete(self, pending=None, password="Kent-Strong-Pass-2026", **extra):
        if pending is not None:
            self.client.cookies[PENDING_COOKIE] = pending
        return self.client.post("/api/account/google/complete", {"password": password, **extra},
                                content_type="application/json", HTTP_ORIGIN=SITE)

    @override_settings(GOOGLE_CLIENT_ID="", GOOGLE_CLIENT_SECRET="")
    def test_hidden_until_configured(self):
        self.assertEqual(self.call("get", "/api/account/google").json(), {"configured": False})
        r = self.client.get("/api/account/google/start")
        self.assertEqual(r["Location"], "/ar/login?google=not_configured")

    def test_start_builds_a_pkce_authorization_url(self):
        self.assertEqual(self.call("get", "/api/account/google").json(), {"configured": True})
        url, query = self.begin()
        self.assertTrue(url.startswith("https://accounts.google.com/o/oauth2/v2/auth?"))
        for part in ("client_id=client-test", "code_challenge_method=S256", "scope=openid+email+profile"):
            self.assertIn(part, url)
        self.assertTrue(query["state"] and query["nonce"] and query["code_challenge"])
        # The verifier sent with the code is the one behind the challenge.
        token = fake_id_token(nonce=query["nonce"])
        with mock.patch("commerce.google.post_token", return_value={"id_token": token}) as post:
            self.client.get("/api/account/google/callback", {"state": query["state"], "code": "code-1"})
        verifier = post.call_args.args[0]["code_verifier"]
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        self.assertEqual(challenge, query["code_challenge"])

    def test_new_customer_must_choose_a_password(self):
        where, post = self.callback()
        self.assertEqual(post.call_args.args[0]["code"], "code-1")
        self.assertEqual(where, "/ar/register?google=complete")
        self.assertFalse(Customer.objects.exists())
        self.assertIsNone(self.signed_in_as())
        pending = self.client.cookies[PENDING_COOKIE].value
        peek = self.pending().json()
        self.assertEqual(peek, {"email": "mona@gmail.com", "firstName": "منى", "lastName": "حسن", "existing": False})
        # Changes need this site's Origin.
        refused = self.client.post("/api/account/google/complete", {"password": "Kent-Strong-Pass-2026", "firstName": "منى"},
                                   content_type="application/json", HTTP_ORIGIN="https://evil.example")
        self.assertEqual(refused.status_code, 403)
        weak = self.complete(password="12345678", firstName="منى")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("password", weak.json()["fields"])
        self.assertFalse(Customer.objects.exists())
        done = self.complete(firstName="منى", lastName="حسن")
        self.assertEqual(done.status_code, 201, done.content)
        customer = Customer.objects.get()
        self.assertEqual((customer.email, customer.google_sub, customer.email_verified), ("mona@gmail.com", "g-100", True))
        self.assertTrue(customer.password)
        self.assertEqual(self.signed_in_as(), str(customer.id))
        # Next time Google signs straight in, and the password works too.
        where, _ = self.callback()
        self.assertEqual(where, "/ar/account")
        self.assertEqual(self.signed_in_as(), str(customer.id))
        login = self.call("post", "/api/account/login",
                          {"email": "mona@gmail.com", "password": "Kent-Strong-Pass-2026"})
        self.assertEqual(login.status_code, 200)
        # The pending step cannot be replayed.
        self.client.cookies.clear()
        self.assertEqual(self.complete(pending, firstName="منى").status_code, 400)

    def test_unverified_password_account_is_joined_only_after_a_new_password(self):
        # Someone registered this Gmail address with a password but never
        # proved it is theirs: Google sign-in must not reuse that password.
        self.assertEqual(self.call("post", "/api/account/register", {
            "email": "mona@gmail.com", "password": "Squatter-Pass-2026", "firstName": "x",
        }).status_code, 202)
        cid = str(Customer.objects.get(email="mona@gmail.com").pk)
        where, _ = self.callback()
        self.assertEqual(where, "/ar/register?google=complete")
        self.assertIsNone(self.signed_in_as())
        self.assertTrue(self.pending().json()["existing"])
        done = self.complete()
        self.assertEqual(done.status_code, 200, done.content)
        self.assertEqual(done.json()["customer"]["id"], cid)
        self.assertEqual(Customer.objects.count(), 1)
        old = self.call("post", "/api/account/login", {"email": "mona@gmail.com", "password": "Squatter-Pass-2026"})
        self.assertEqual(old.status_code, 401)

    def test_verified_account_with_the_same_email_signs_straight_in(self):
        cid = self.register("mona@gmail.com")
        Customer.objects.update(email_verified=True)
        where, _ = self.callback()
        self.assertEqual(where, "/ar/account")
        self.assertEqual(self.signed_in_as(), cid)
        self.assertEqual(Customer.objects.get().google_sub, "g-100")

    def test_rejected_identities(self):
        for claims, code in [({"email_verified": False}, "unverified"), ({"aud": "other"}, "google_failed"),
                             ({"nonce": "other"}, "google_failed"), ({"exp": 1}, "google_failed"),
                             ({"iss": "https://evil.example"}, "google_failed")]:
            where, _ = self.callback(**claims)
            self.assertEqual(where, f"/ar/login?google={code}", claims)
            self.assertIsNone(self.signed_in_as())
        self.client.cookies.clear()
        self.assertEqual(self.complete("forged").json()["code"], "expired")
        self.register("mona@gmail.com")
        Customer.objects.update(email_verified=True, is_active=False)
        self.assertEqual(self.callback()[0], "/ar/login?google=inactive")
        # The same Google account, already linked: still refused while inactive.
        Customer.objects.update(google_sub="g-100")
        self.assertEqual(self.callback()[0], "/ar/login?google=inactive")

    def test_email_linked_to_another_google_account(self):
        self.register("mona@gmail.com")
        Customer.objects.update(email_verified=True, google_sub="g-other")
        self.assertEqual(self.callback()[0], "/ar/login?google=linked_other")
        self.assertEqual(Customer.objects.get().google_sub, "g-other")


class CustomerDeletionTests(Api):
    def test_accounts_stay_listed_without_orders_and_after_cancelling(self):
        quiet = self.register("quiet@example.com")
        buyer = self.register("buyer@example.com")
        order = self.order(buyer, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]
        cancelled = self.call("post", f"/api/account/orders/{order['number']}",
                              {"action": "cancel", "version": order["version"]}, customer=buyer)
        self.assertEqual(cancelled.status_code, 200, cancelled.content)
        listed = {c["id"]: c for c in self.call("get", "/api/admin/customers", role="ADMIN").json()["customers"]}
        self.assertIn(quiet, listed)
        self.assertEqual(listed[buyer]["orders"], 0)
        self.assertTrue(Customer.objects.get(pk=buyer).is_active)

    def test_staff_set_a_new_password_for_a_customer_who_forgot_it(self):
        from catalog.models import AuditEntry

        cid = self.register()
        Customer.objects.filter(pk=cid).update(failed_logins=3)
        path = f"/api/admin/customers/{cid}/password"
        # Signed-out callers and customers cannot; a weak password is refused.
        self.assertEqual(self.call("post", path, {"password": "New-Kent-Pass-2026"}).status_code, 403)
        self.assertEqual(
            self.call("post", path, {"password": "New-Kent-Pass-2026"}, customer=cid).status_code, 403)
        weak = self.call("post", path, {"password": "123"}, role="ADMIN")
        self.assertEqual((weak.status_code, weak.json()["code"]), (400, "invalid"))
        missing = "00000000-0000-0000-0000-000000000000"
        self.assertEqual(self.call("post", f"/api/admin/customers/{missing}/password",
                                   {"password": "New-Kent-Pass-2026"}, role="ADMIN").status_code, 404)

        r = self.call("post", path, {"password": "New-Kent-Pass-2026"}, role="ADMIN")
        self.assertEqual(r.status_code, 200, r.content)
        login = lambda p: self.call("post", "/api/account/login",
                                    {"email": "mohamed@example.com", "password": p})
        self.assertEqual(login("Kent-Strong-Pass-2026").status_code, 401)
        self.assertEqual(login("New-Kent-Pass-2026").status_code, 200)
        entry = AuditEntry.objects.get(entity="customer", entity_id=cid)
        self.assertEqual((entry.action, entry.role), ("password", "ADMIN"))
        self.assertNotIn("New-Kent-Pass-2026", json.dumps(entry.payload))

    def test_only_super_admin_deletes_and_orders_stay(self):
        from catalog.models import AuditEntry

        cid = self.register()
        order = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]
        path = f"/api/admin/customers/{cid}"
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": True}, role="ADMIN").status_code, 403)
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": True}).status_code, 403)
        self.assertEqual(self.call("post", path, {"action": "delete"}, role="SUPER_ADMIN").status_code, 400)
        self.assertTrue(Customer.objects.filter(pk=cid).exists())
        old_cookie = sessions.customer_cookie_value(cid)

        deleted = self.call("post", path, {"action": "delete", "confirm": True}, role="SUPER_ADMIN")
        self.assertEqual(deleted.status_code, 200, deleted.content)
        self.assertEqual(deleted.json()["deleted"]["orders"], [order["number"]])
        self.assertFalse(Customer.objects.filter(pk=cid).exists())
        self.assertFalse(Address.objects.filter(customer_id=cid).exists())
        kept = Order.objects.get(number=order["number"])
        self.assertIsNone(kept.customer_id)
        self.assertEqual(kept.contact["email"], "mohamed@example.com")
        self.assertEqual((kept.items.count(), kept.payments.count()), (1, 1))
        staff_view = self.call("get", f"/api/admin/orders/{order['number']}", role="ADMIN")
        self.assertEqual(staff_view.status_code, 200)
        entry = AuditEntry.objects.get(entity="customer", entity_id=cid)
        self.assertEqual((entry.action, entry.role), ("delete", "SUPER_ADMIN"))
        self.assertEqual(entry.payload["orders"], [order["number"]])
        # Signed-out: the old session no longer works; the email is free again.
        self.client.cookies.clear()
        self.client.cookies[sessions.CUSTOMER_COOKIE] = old_cookie
        self.assertEqual(self.client.get("/api/account/me").status_code, 401)
        self.assertEqual(self.call("post", path, {"action": "delete", "confirm": True}, role="SUPER_ADMIN").status_code, 404)
        self.register()
