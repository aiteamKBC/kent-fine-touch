from .models import ContactMessage
from .tests import Api

MESSAGE = {
    "name": "أحمد علي",
    "email": "ahmed@example.com",
    "phone": "01012345678",
    "country": "مصر",
    "message": "أريد عرض سعر لطقم مكتب لعشرة موظفين.",
}


class ContactMessageTests(Api):
    def test_a_message_from_the_contact_form_reaches_staff(self):
        sent = self.call("post", "/api/v1/contact", MESSAGE)
        self.assertEqual(sent.status_code, 201, sent.content)
        listed = self.call("get", "/api/v1/messages", role="ADMIN")
        self.assertEqual(listed.status_code, 200)
        body = listed.json()
        self.assertEqual(body["unread"], 1)
        self.assertEqual(body["messages"][0]["name"], "أحمد علي")
        self.assertEqual(body["messages"][0]["message"], MESSAGE["message"])
        pk = body["messages"][0]["id"]
        marked = self.call("put", f"/api/v1/messages/{pk}", {"read": True}, role="ADMIN")
        self.assertEqual(marked.json()["unread"], 0)
        removed = self.call("delete", f"/api/v1/messages/{pk}", role="SUPER_ADMIN")
        self.assertEqual(removed.json()["messages"], [])

    def test_missing_or_wrong_fields_are_refused(self):
        response = self.call("post", "/api/v1/contact", {**MESSAGE, "email": "not-an-email", "phone": "12", "message": ""})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"], {"email": "invalid", "phone": "invalid", "message": "required"})
        self.assertFalse(ContactMessage.objects.exists())

    def test_the_same_sender_cannot_flood_the_inbox(self):
        for _ in range(3):
            self.assertEqual(self.call("post", "/api/v1/contact", MESSAGE).status_code, 201)
        self.assertEqual(self.call("post", "/api/v1/contact", MESSAGE).status_code, 429)
        self.assertEqual(ContactMessage.objects.count(), 3)

    def test_bots_filling_the_hidden_field_are_ignored(self):
        response = self.call("post", "/api/v1/contact", {**MESSAGE, "website": "http://spam"})
        self.assertEqual(response.status_code, 201)
        self.assertFalse(ContactMessage.objects.exists())

    def test_only_staff_who_see_customers_read_messages(self):
        self.call("post", "/api/v1/contact", MESSAGE)
        self.assertEqual(self.call("get", "/api/v1/messages").status_code, 403)
        pk = ContactMessage.objects.get().pk
        self.assertEqual(self.call("delete", f"/api/v1/messages/{pk}").status_code, 403)
        self.assertTrue(ContactMessage.objects.exists())
