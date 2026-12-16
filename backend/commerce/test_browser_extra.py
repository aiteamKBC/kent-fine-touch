"""The sales history CSV and the addresses Paymob sends the browser and its
server to (documentation/REACT_MIGRATION.md)."""

import json
from unittest import mock

from django.test import override_settings

from commerce.browser_extra import cell

from .tests import Api


class HistoryCsvTests(Api):
    def test_every_row_with_arabic_headers(self):
        mohamed = self.register()
        self.order(mohamed, [{"variantId": "v_brown", "quantity": 1}])
        r = self.call("get", "/api/admin/history/transactions?format=csv&page=3", role="ADMIN")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Content-Type"], "text/csv; charset=utf-8")
        self.assertRegex(r["Content-Disposition"], r'^attachment; filename="kent-history-transactions-\d{4}-\d\d-\d\d\.csv"$')
        text = r.content.decode("utf-8")
        self.assertTrue(text.startswith("﻿\"التاريخ\",\"رقم الطلب\""))
        lines = text.split("\r\n")
        self.assertEqual(len(lines), 2)  # the page is ignored: every row
        self.assertIn('"طقم ليندا"', lines[1])
        self.assertIn('"16500"', lines[1])

        for tab in ("customers", "products"):
            self.assertEqual(self.call("get", f"/api/admin/history/{tab}?format=csv", role="ADMIN").status_code, 200)
        self.assertEqual(self.call("get", "/api/admin/history/orders?format=csv", role="ADMIN").status_code, 403)

    def test_staff_only(self):
        self.assertEqual(self.call("get", "/api/admin/history/products?format=csv").status_code, 403)
        self.assertEqual(self.client.get("/api/admin/history/products?format=csv").status_code, 403)

    def test_formulas_are_neutralised(self):
        self.assertEqual(cell("=HYPERLINK(1)"), "\"'=HYPERLINK(1)\"")
        self.assertEqual(cell("@x"), "\"'@x\"")
        self.assertEqual(cell("-5"), '"-5"')
        self.assertEqual(cell('a "b"'), '"a ""b"""')
        self.assertEqual(cell(None), '""')
        self.assertEqual(cell(150.0), '"150"')


@override_settings(KENT_EMAIL_CODES=False)
class PaymobBrowserTests(Api):
    def test_return_only_locates_the_order(self):
        r = self.client.get("/api/paymob/return/1042?lang=en")
        self.assertEqual(r.status_code, 303)
        self.assertEqual(r["Location"], "/en/order-confirmation?number=1042&paymob=return")
        self.assertEqual(r["Referrer-Policy"], "no-referrer")
        self.assertEqual(self.client.get("/api/paymob/return/1042?lang=fr")["Location"],
                         "/ar/order-confirmation?number=1042&paymob=return")
        self.assertEqual(self.client.get("/api/paymob/return/abc").status_code, 404)
        self.assertEqual(self.client.get("/api/paymob/return/1234567890").status_code, 404)

    def test_resume(self):
        # Signed out: the order page.
        r = self.client.get("/api/paymob/resume/7")
        self.assertEqual((r.status_code, r["Location"]), (303, "/ar/order-confirmation?number=7"))
        self.client.post("/api/account/register", data=json.dumps({
            "email": "mona@example.com", "password": "Kent-Strong-Pass-2026", "firstName": "منى", "lastName": "علي",
        }), content_type="application/json", HTTP_ORIGIN="http://testserver")
        self.assertIn("kent-customer", self.client.cookies)
        # Not their card order: the order page.
        self.assertEqual(self.client.get("/api/paymob/resume/7")["Location"], "/ar/order-confirmation?number=7")
        with mock.patch("commerce.payment_api.resume_paymob") as resume:
            resume.return_value = mock.Mock(status_code=200, data={"checkoutUrl": "https://accept.paymob.com/x"})
            self.assertEqual(self.client.get("/api/paymob/resume/7")["Location"], "https://accept.paymob.com/x")
            resume.side_effect = RuntimeError("Paymob down")
            self.assertEqual(self.client.get("/api/paymob/resume/7")["Location"], "/ar/order-confirmation?number=7")

    def test_webhook_checks_before_the_signature(self):
        post = lambda query, body: self.client.post(
            "/api/paymob/webhook" + query, data=body, content_type="application/json")
        self.assertEqual(post("", "{}").status_code, 403)
        self.assertEqual(post("?hmac=xyz", "{}").status_code, 403)
        good = "?hmac=" + "a" * 128
        self.assertEqual(post(good, "x" * 262145).status_code, 413)
        self.assertEqual(post(good, "{not json").status_code, 400)
        # Well-formed but wrongly signed: refused by the payment code.
        r = post(good, json.dumps({"type": "TRANSACTION", "obj": {}}))
        self.assertEqual((r.status_code, r.json()["code"]), (403, "invalid_signature"))
        # Paymob's server sends no Origin and no cookie.
        self.assertEqual(post(good, json.dumps({"type": "TOKEN"})).json(), {"ok": True})
