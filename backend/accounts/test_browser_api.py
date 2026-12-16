"""The /api/... addresses the React interface calls (kent/api_routes.py),
signed in with Django's own cookies."""

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from catalog.models import Product, Variant
from commerce.models import Order

from .test_browser import Browser
from .tests import PASSWORD, staff


class StaffAddressTests(Browser):
    def setUp(self):
        staff("sara", "SUPER_ADMIN")

    def sign_in(self):
        r = self.send("post", "/api/staff/login", {"username": "sara", "password": PASSWORD})
        self.assertEqual((r.status_code, r.json()["staff"]["username"]), (200, "sara"))
        self.assertIn("kent-staff", r.cookies)

    def test_sign_in_and_admin_reads(self):
        self.assertEqual(self.send("get", "/api/admin/orders").status_code, 403)
        self.sign_in()
        for path in ("/api/admin/orders", "/api/admin/orders/summary", "/api/admin/customers", "/api/admin/messages",
                     "/api/admin/payments", "/api/admin/staff", "/api/admin/products", "/api/admin/collections",
                     "/api/admin/reviews", "/api/admin/home-video", "/api/admin/whatsapp",
                     "/api/admin/social-links", "/api/admin/customer-service", "/api/admin/history/products"):
            self.assertEqual(self.send("get", path).status_code, 200, path)
        csv = self.send("get", "/api/admin/history/customers?format=csv")
        self.assertEqual(csv["Content-Type"], "text/csv; charset=utf-8")
        self.assertEqual(self.send("get", "/api/admin/history/other").status_code, 403)
        self.assertEqual(self.send("post", "/api/staff/session").json(), {"renewed": True})
        self.send("post", "/api/staff/logout")
        self.assertEqual(self.send("get", "/api/admin/orders").status_code, 403)

    def test_actions_need_a_known_action(self):
        self.sign_in()
        self.assertEqual(self.send("post", "/api/admin/orders/1", {"action": "nothing"}).status_code, 403)
        self.assertEqual(self.send("post", "/api/admin/orders/1", {"action": "status", "status": "confirmed"}).status_code, 404)
        self.assertEqual(self.send("post", "/api/admin/staff/invitations/1", {}).status_code, 403)
        self.assertEqual(
            self.send("post", "/api/admin/customers/00000000-0000-0000-0000-000000000000", {}).status_code, 403)
        # Changes still need this site's Origin.
        r = self.send("post", "/api/admin/orders/1", {"action": "status", "status": "confirmed"}, origin=None)
        self.assertEqual(r.status_code, 403)

    def test_collection_order(self):
        self.sign_in()
        product = Product.objects.create(id="prd_test_1", handle="prd-test-1", title_ar="طقم مكتب",
                                         status="Active", category="office-sets")
        Variant.objects.create(id="v_test_1", product=product, price=100)
        r = self.send("post", "/api/admin/collections", {"collection": "office-sets", "ids": ["prd_test_1"], "expected": None})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("updatedAt", r.json())
        self.assertEqual(self.send("post", "/api/admin/collections", {"collection": "review", "ids": [], "expected": None}).status_code, 400)
        self.assertEqual(self.send("post", "/api/admin/collections", {"collection": "office-sets", "ids": [], "expected": None, "x": 1}).status_code, 400)
        self.assertTrue(Product.objects.filter(pk="prd_test_1").exists())

    def test_review_upload_refusals_use_short_keys(self):
        self.sign_in()
        r = self.client.post("/api/admin/reviews", {"image": SimpleUploadedFile("x.png", b"not an image", "image/png")}, HTTP_ORIGIN="http://testserver")
        self.assertIn(r.status_code, (400, 415))
        self.assertEqual(r.json()["error"], "type")

    def test_preview_end_keeps_the_sign_in(self):
        self.sign_in()
        self.send("delete", "/api/preview-session")
        self.assertEqual(self.send("get", "/api/staff/me").status_code, 200)


@override_settings(KENT_EMAIL_CODES=False, KENT_EXTRA_EMAIL_DOMAINS=("example.com",))
class CustomerAddressTests(Browser):
    def test_account_steps(self):
        self.assertEqual(self.send("get", "/api/account/bag", **{"X-Kent-Guest-Ok": "1"}).status_code, 204)
        self.assertEqual(self.send("get", "/api/account/me").status_code, 401)
        r = self.send("post", "/api/account/register", {
            "email": "mona@example.com", "password": "Kent-Strong-Pass-2026", "firstName": "منى", "lastName": "علي",
        })
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self.send("get", "/api/account/me").json()["customer"]["email"], "mona@example.com")
        self.assertEqual(self.send("get", "/api/account/orders").json(), {"orders": []})
        r = self.send("put", "/api/account/me", {"firstName": "منى", "lastName": "حسن", "phone": ""})
        self.assertEqual(r.json()["customer"]["lastName"], "حسن")
        self.assertEqual(self.send("get", "/api/account/google").status_code, 200)
        self.assertEqual(self.send("get", "/api/catalog/items?ids=a,b").json(), {"products": []})
        self.send("post", "/api/account/logout")
        self.assertEqual(self.send("get", "/api/account/me").status_code, 401)
        self.assertEqual(Order.objects.count(), 0)
