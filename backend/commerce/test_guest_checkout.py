"""Buying without an account: the order, its private link, the email and
joining the account once the same email is confirmed."""

import base64

from django.core import mail
from django.test import override_settings

from catalog.models import Variant
from files.storage import storage_for
from files.tests import png

from .models import Order
from .tests import Api

GUEST = {"email": "guest@example.com", "paymentMethod": "cod", "idempotencyKey": "guest-1"}


class GuestCheckoutTests(Api):
    def guest_order(self, **extra):
        return self.call("post", "/api/checkout/guest", {
            "items": [{"variantId": "v_brown", "quantity": 1}], "address": self.address, **GUEST, **extra,
        })

    def test_a_guest_buys_gets_an_email_and_a_private_link(self):
        r = self.guest_order()
        self.assertEqual(r.status_code, 201, r.content)
        number, key = r.json()["order"]["number"], r.json()["accessKey"]
        order = Order.objects.get(number=number)
        self.assertIsNone(order.customer)
        self.assertEqual(order.contact["email"], "guest@example.com")
        self.assertNotIn(key, order.access_key)  # only a digest is stored
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)
        # The confirmation email carries the number and the private link.
        sent = [m for m in mail.outbox if m.to == ["guest@example.com"]]
        self.assertEqual(len(sent), 1)
        self.assertIn(str(number), sent[0].subject)
        self.assertIn(f"number={number}&key={key}", sent[0].body)
        # The link opens the order; another key or no key does not.
        self.assertEqual(self.call("get", f"/api/orders/guest/{number}?key={key}").status_code, 200)
        self.assertEqual(self.call("get", f"/api/orders/guest/{number}?key=wrong").status_code, 404)
        self.assertEqual(self.call("get", f"/api/orders/guest/{number}").status_code, 404)

    def test_the_page_promises_an_email_only_while_email_works(self):
        r = self.guest_order()
        number, key = r.json()["order"]["number"], r.json()["accessKey"]
        for on in (True, False):
            with self.subTest(email=on), override_settings(KENT_EMAIL_CODES=on):
                self.assertIs(self.call("get", "/api/checkout/options").json()["emailOn"], on)
                order = self.call("get", f"/api/orders/guest/{number}?key={key}").json()
                self.assertIs(order["emailOn"], on)

    def test_a_double_submit_returns_the_same_order_and_link(self):
        first = self.guest_order().json()
        again = self.guest_order()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json()["order"]["number"], first["order"]["number"])
        self.assertEqual(again.json()["accessKey"], first["accessKey"])
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(len(mail.outbox), 1)

    def test_guests_pay_on_delivery_and_need_an_email(self):
        self.assertEqual(self.guest_order(paymentMethod="paymob_card").status_code, 400)
        self.assertEqual(self.guest_order(email="not-an-email").status_code, 400)
        self.assertEqual(self.guest_order(address={"addressId": 1}).status_code, 400)
        self.assertFalse(Order.objects.exists())

    def test_the_order_joins_the_account_once_the_email_is_confirmed(self):
        number = self.guest_order().json()["order"]["number"]
        cid = self.register("guest@example.com")  # registers and confirms the emailed code
        orders = self.call("get", "/api/account/orders", customer=cid).json()["orders"]
        self.assertEqual([o["number"] for o in orders], [number])

    def test_signed_in_customers_get_the_confirmation_email_too(self):
        cid = self.register()
        mail.outbox.clear()
        number = self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).json()["order"]["number"]
        self.assertEqual(len(mail.outbox), 1)
        # The link opens the order in the account (a page that exists).
        self.assertIn(f"/ar/order-confirmation?number={number}", mail.outbox[0].body)
        self.assertNotIn("key=", mail.outbox[0].body)

    def test_the_private_link_still_works_after_the_order_joins_an_account(self):
        r = self.guest_order().json()
        self.register("guest@example.com")
        reply = self.call("get", f"/api/orders/guest/{r['order']['number']}?key={r['accessKey']}")
        self.assertEqual(reply.status_code, 200)

    def test_a_guest_order_placed_later_joins_at_the_next_sign_in(self):
        cid = self.register("guest@example.com")
        number = self.guest_order().json()["order"]["number"]
        self.assertIsNone(Order.objects.get(number=number).customer)
        r = self.call("post", "/api/account/login", {"email": "guest@example.com", "password": "Kent-Strong-Pass-2026"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(str(Order.objects.get(number=number).customer_id), cid)



class OpenOrderCapTests(Api):
    """Unpaid orders waiting for review hold stock; a buyer may have three."""

    def test_a_guest_may_have_three_orders_waiting_by_email_or_mobile(self):
        Variant.objects.filter(pk="v_brown").update(inventory=50)
        for i in range(3):
            r = self.call("post", "/api/checkout/guest", {
                "items": [{"variantId": "v_brown", "quantity": 1}], "address": self.address,
                "email": "guest@example.com", "paymentMethod": "cod", "idempotencyKey": f"g{i}",
            })
            self.assertEqual(r.status_code, 201, r.content)
        fourth = {"items": [{"variantId": "v_brown", "quantity": 1}], "address": self.address,
                  "email": "other@example.com", "paymentMethod": "cod", "idempotencyKey": "g4"}
        # Another email, same mobile: still the same buyer.
        r = self.call("post", "/api/checkout/guest", fourth)
        self.assertEqual((r.status_code, r.json()["code"]), (409, "open_orders"))
        # Once staff confirm one, a new order goes through.
        Order.objects.filter(number=Order.objects.order_by("number").first().number).update(
            status=Order.Status.CONFIRMED)
        self.assertEqual(self.call("post", "/api/checkout/guest", fourth).status_code, 201)

    def test_an_account_may_have_three_orders_waiting(self):
        cid = self.register()
        Variant.objects.filter(pk="v_brown").update(inventory=50)
        for _ in range(3):
            self.assertEqual(self.order(cid, [{"variantId": "v_brown", "quantity": 1}]).status_code, 201)
        r = self.order(cid, [{"variantId": "v_brown", "quantity": 1}])
        self.assertEqual((r.status_code, r.json()["code"]), (409, "open_orders"))
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 47)  # the refused order took nothing



class CheckoutInputTests(Api):
    def test_an_address_id_that_is_not_a_number_is_refused_cleanly(self):
        cid = self.register()
        for bad in ("abc", -1, True, 1.5, "1; drop"):
            with self.subTest(addressId=bad):
                r = self.order(cid, [{"variantId": "v_brown", "quantity": 1}], address={"addressId": bad})
                self.assertEqual((r.status_code, r.json()["code"]), (404, "address"))

    def test_a_failed_checkout_removes_the_logo_it_stored(self):
        self.set.customization = {**self.set.customization, "logo": True}
        self.set.save(update_fields=["customization"])
        storage = storage_for("orders")
        for entry in storage.list():  # start from an empty test folder
            storage.remove(entry["name"])

        def logo(color):
            return "data:image/png;base64," + base64.b64encode(png(color=color)).decode()

        def guest(key, quantity, image):
            return self.call("post", "/api/checkout/guest", {
                **GUEST, "idempotencyKey": key, "address": self.address,
                "items": [{"variantId": "v_brown", "quantity": quantity, "personalization": {"logo": image}}],
            })

        kept = guest("ok", 1, logo((1, 2, 3)))
        self.assertEqual(kept.status_code, 201, kept.content)
        used = Order.objects.get(number=kept.json()["order"]["number"]).items.get().customization["logo"]
        # Too many units: refused after the logo was stored.
        r = guest("too-many", 9, logo((4, 5, 6)))
        self.assertEqual((r.status_code, r.json()["code"]), (409, "stock"))
        self.assertEqual([e["name"] for e in storage.list()], [used.removeprefix("/order-files/")])
        # The same image as a placed order: that order's file stays.
        self.assertEqual(guest("again", 9, logo((1, 2, 3))).status_code, 409)
        self.assertTrue(storage.exists(used.removeprefix("/order-files/")))

    def test_a_storage_failure_during_cleanup_keeps_the_real_error(self):
        from unittest import mock

        from files.storage import StorageError

        self.set.customization = {**self.set.customization, "logo": True}
        self.set.save(update_fields=["customization"])
        image = "data:image/png;base64," + base64.b64encode(png(color=(7, 8, 9))).decode()
        with mock.patch.object(type(storage_for("orders")), "remove", side_effect=StorageError("down")), \
                self.assertLogs("commerce.api", "ERROR"):
            r = self.call("post", "/api/checkout/guest", {
                **GUEST, "idempotencyKey": "cleanup-down", "address": self.address,
                "items": [{"variantId": "v_brown", "quantity": 9, "personalization": {"logo": image}}],
            })
        self.assertEqual((r.status_code, r.json()["code"]), (409, "stock"))
