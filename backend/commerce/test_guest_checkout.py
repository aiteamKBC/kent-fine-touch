"""Buying without an account: the order, its private link, the email and
joining the account once the same email is confirmed."""

from django.core import mail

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
