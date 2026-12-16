import hashlib
import hmac
import json
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import urlencode

from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from .models import Customer, Order, Payment, PaymobCheckout
from .paymob import expire_checkouts
from .paymob_gateway import PaymobUnavailable
from .tests import Api


@override_settings(
    PAYMOB_MODE="test",
    PAYMOB_SITE_URL="https://kent.example.test",
    PAYMOB_PUBLIC_KEY="egy_pk_test_example",
    PAYMOB_SECRET_KEY="egy_sk_test_example",
    PAYMOB_HMAC_SECRET="example-callback-secret",
    PAYMOB_INTEGRATION_IDS="50001",
)
class PaymobCheckoutTests(Api):
    def setUp(self):
        super().setUp()
        self.customer = Customer.objects.create(email="buyer@example.com", first_name="محمد", last_name="علي")
        self.items = [{"variantId": "v_brown", "quantity": 1, "price": 1}]

    def card_order(self, key="card-request-1"):
        return self.order(self.customer.id, self.items, paymentMethod="paymob_card", idempotencyKey=key)

    def start(self):
        with patch("commerce.paymob_gateway.create_intention", return_value=(50002, "test-intention")):
            response = self.card_order()
            self.assertEqual(response.status_code, 201, response.content)
            return Order.objects.get()

    def notify(self, signature=None, **changes):
        obj = {
            "amount_cents": 1650000, "created_at": "2026-12-13T12:00:00.000000",
            "currency": "EGP", "error_occured": False, "has_parent_transaction": False,
            "id": 50003, "integration_id": 50001, "is_3d_secure": True,
            "is_auth": False, "is_capture": False, "is_refunded": False,
            "is_standalone_payment": True, "is_voided": False,
            "order": {"id": 50002}, "owner": 50004, "pending": False,
            "source_data": {"pan": "1234", "sub_type": "Visa", "type": "card"},
            "success": True, **changes,
        }
        # Use the published field order independently of the production helper.
        values = (
            obj["amount_cents"], obj["created_at"], obj["currency"], obj["error_occured"],
            obj["has_parent_transaction"], obj["id"], obj["integration_id"], obj["is_3d_secure"],
            obj["is_auth"], obj["is_capture"], obj["is_refunded"], obj["is_standalone_payment"],
            obj["is_voided"], obj["order"]["id"], obj["owner"], obj["pending"],
            obj["source_data"]["pan"], obj["source_data"]["sub_type"], obj["source_data"]["type"], obj["success"],
        )
        encoded = "".join(json.dumps(v) if type(v) is bool else str(v) for v in values)
        signature = signature or hmac.new(b"example-callback-secret", encoded.encode(), hashlib.sha512).hexdigest()
        return self.call("post", "/api/paymob/webhook?" + urlencode({"hmac": signature}), {
            "type": "TRANSACTION", "obj": obj,
        })

    def test_checkout_option_and_idempotent_reservation(self):
        options = self.call("get", "/api/checkout/options").json()
        self.assertEqual(options["paymentMethods"], ["cod", "paymob_card"])
        with override_settings(PAYMOB_SECRET_KEY=""):
            self.assertEqual(self.call("get", "/api/checkout/options").json()["paymentMethods"], ["cod"])
            self.assertEqual(self.card_order().status_code, 400)

        with patch("commerce.paymob_gateway.create_intention", return_value=(50002, "test-intention")) as create:
            response = self.card_order()
            again = self.card_order()
            different = self.card_order("another-submission")
        self.assertEqual((response.status_code, again.status_code, different.status_code), (201, 200, 409))
        self.assertEqual(different.json()["resumeNumber"], response.json()["order"]["number"])
        self.assertEqual(create.call_count, 1)
        self.assertEqual(create.call_args.args[1].total, 16500)
        self.assertIn("https://eg.checkout.paymob.com/", response.json()["checkoutUrl"])
        self.assertEqual(response.json()["checkoutUrl"], again.json()["checkoutUrl"])
        self.assertEqual(response.json()["order"]["status"], "awaiting_payment")
        self.assertEqual(self.call("get", "/api/admin/orders/summary", role="ADMIN").json()["pending"], 0)
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)

    def test_provider_error_releases_stock_and_creates_no_order(self):
        with patch("commerce.paymob_gateway.create_intention", side_effect=PaymobUnavailable):
            response = self.card_order()
        self.assertEqual(response.status_code, 502)
        self.assertFalse(Order.objects.exists())
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)

    @override_settings(PAYMOB_MODE="")
    def test_cash_checkout_and_payments_list_do_not_query_the_paymob_table(self):
        with CaptureQueriesContext(connection) as queries:
            placed = self.order(self.customer.id, self.items)
            response = self.call("get", "/api/admin/payments", role="SUPER_ADMIN")
        self.assertEqual(placed.status_code, 201)
        self.assertEqual(response.status_code, 200)
        row = response.json()["payments"][0]
        self.assertEqual(row["number"], placed.json()["order"]["number"])
        self.assertEqual((row["method"], row["status"]), ("cod", "pending"))
        self.assertFalse(any(PaymobCheckout._meta.db_table in q["sql"] for q in queries))

    def test_signed_payment_sets_paid_once_and_reports_the_order_number(self):
        order = self.start()
        self.assertEqual(self.notify(signature="0" * 128).status_code, 403)
        self.assertEqual(self.notify(amount_cents=500).status_code, 409)
        self.assertEqual(self.notify(integration_id=50999).status_code, 409)
        self.assertEqual(self.notify(pending=True).status_code, 200)
        self.assertEqual(self.notify(is_auth=True).status_code, 200)
        self.assertEqual(self.notify(success=False, error_occured=True).status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.payment_status, "unpaid")
        self.assertEqual(order.payments.get().status, "failed")
        for action, body in (("paid", {}), ("status", {"status": "confirmed"}), ("delete", {"confirm": True})):
            self.assertEqual(self.call("post", f"/api/admin/orders/{order.number}", {"action": action, **body}, role="SUPER_ADMIN").status_code, 409)
        self.assertEqual(self.notify().status_code, 200)
        self.assertEqual(self.notify().status_code, 200)
        order.refresh_from_db()
        self.assertEqual((order.status, order.payment_status), ("pending", "paid"))
        self.assertEqual((order.payments.count(), order.payments.get().reference), (1, "50003"))
        alerts = self.call("get", "/api/admin/payments?alerts=1", role="SUPER_ADMIN").json()["alerts"]
        self.assertEqual([(a["number"], a["review"]) for a in alerts], [(order.number, False)])
        rows = self.call("get", f"/api/admin/payments?q={order.number}", role="SUPER_ADMIN").json()["payments"]
        self.assertEqual([(p["number"], p["status"]) for p in rows], [(order.number, "succeeded")])
        self.assertEqual(self.call("get", "/api/admin/payments", customer=self.customer.id).status_code, 403)
        # Paid: "Complete payment" leads back to the order page, not to Paymob.
        resumed = self.call("get", f"/api/paymob/resume/{order.number}", customer=self.customer.id)
        self.assertEqual((resumed.status_code, resumed["Location"]),
                         (303, f"/ar/order-confirmation?number={order.number}"))

    def test_expired_stock_and_late_payment_are_reconciled_separately(self):
        order = self.start()
        PaymobCheckout.objects.update(expires_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(expire_checkouts(), 1)
        self.assertEqual(expire_checkouts(), 0)
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 3)
        self.assertEqual(self.notify().status_code, 200)
        order.refresh_from_db()
        self.assertEqual((order.status, order.payment_status), ("cancelled", "paid"))
        self.assertEqual(order.payments.get().status, Payment.Status.SUCCEEDED)
        alerts = self.call("get", "/api/admin/payments?alerts=1", role="SUPER_ADMIN").json()["alerts"]
        self.assertTrue(alerts[0]["review"])

    def test_an_expired_link_does_not_block_a_new_card_checkout(self):
        first = self.start()
        with patch("commerce.paymob_gateway.create_intention", return_value=(50003, "second")) as create:
            # The first link is still open: finish it first.
            self.assertEqual(self.card_order("card-request-2").status_code, 409)
            # Its link expired a few minutes ago: a new checkout replaces it.
            PaymobCheckout.objects.update(expires_at=timezone.now() - timedelta(minutes=3))
            second = self.order(self.customer.id, self.items, paymentMethod="paymob_card",
                                idempotencyKey="card-request-3", locale="en")
        self.assertEqual(second.status_code, 201, second.content)
        self.assertEqual(create.call_args.kwargs["locale"], "en")
        first.refresh_from_db()
        self.assertEqual(first.status, "cancelled")
        self.brown.refresh_from_db()
        self.assertEqual(self.brown.inventory, 2)
