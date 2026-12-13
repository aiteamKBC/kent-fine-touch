"""Commerce: customers, addresses, orders, order lines and payments.

Orders are the single source for the staff History views (transactions,
customers, products sold). Order lines keep a snapshot of what was sold
(title, options, price, customization) so history stays correct even if a
product is later edited, hidden or deleted. Amounts are EGP.
"""

import uuid

from django.db import models


class Source(models.TextChoices):
    STORE = "store", "Online store"
    SHOPIFY = "shopify", "Shopify history"
    MANUAL = "manual", "Entered by staff"


class Customer(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, null=True, blank=True)
    first_name = models.CharField(max_length=150, blank=True, default="")
    last_name = models.CharField(max_length=150, blank=True, default="")
    # Collected for delivery only (no phone login).
    phone = models.CharField(max_length=40, blank=True, default="")
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.STORE)
    # Identity in the source system for idempotent imports (never invented).
    source_id = models.CharField(max_length=100, blank=True, default="")
    accepts_marketing = models.BooleanField(default=False)
    # Store accounts sign in with email and password (no phone login). The
    # hash uses Django's password hashers; imported customers have none.
    password = models.CharField(max_length=256, blank=True, default="")
    is_active = models.BooleanField(default=True)
    email_verified = models.BooleanField(default=False)
    # The Google account ("sub") linked by Sign in with Google, if any.
    google_sub = models.CharField(max_length=255, unique=True, null=True, blank=True, editable=False)
    failed_logins = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    last_login_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "عميل"
        verbose_name_plural = "العملاء"
        constraints = [
            models.UniqueConstraint(
                fields=["source", "source_id"],
                condition=~models.Q(source_id=""),
                name="unique_customer_source_identity",
            )
        ]

    def __str__(self):
        return " ".join(p for p in [self.first_name, self.last_name] if p) or (
            self.email or str(self.id)
        )


class Address(models.Model):
    customer = models.ForeignKey(
        Customer, on_delete=models.CASCADE, related_name="addresses"
    )
    name = models.CharField(max_length=200, blank=True, default="")
    phone = models.CharField(max_length=40, blank=True, default="")
    line1 = models.CharField(max_length=300)
    line2 = models.CharField(max_length=300, blank=True, default="")
    city = models.CharField(max_length=120)
    governorate = models.CharField(max_length=120, blank=True, default="")
    country = models.CharField(max_length=2, default="EG")
    is_default = models.BooleanField(default=False)

    class Meta:
        verbose_name = "عنوان"
        verbose_name_plural = "العناوين"


class Order(models.Model):
    class Status(models.TextChoices):
        AWAITING_PAYMENT = "awaiting_payment"
        PENDING = "pending"
        CONFIRMED = "confirmed"
        PREPARING = "preparing"
        SHIPPED = "shipped"
        DELIVERED = "delivered"
        CANCELLED = "cancelled"
        RETURNED = "returned"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid"
        PAID = "paid"
        PARTIALLY_REFUNDED = "partially_refunded"
        REFUNDED = "refunded"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    number = models.PositiveIntegerField(unique=True)
    customer = models.ForeignKey(
        Customer, on_delete=models.PROTECT, null=True, blank=True, related_name="orders"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    payment_status = models.CharField(
        max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID
    )
    payment_method = models.CharField(max_length=40, blank=True, default="")
    currency = models.CharField(max_length=3, default="EGP")
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    # Unused: the store charges no shipping. The column stays (always 0) so no
    # migration touches existing orders.
    shipping = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    customization_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    # Delivery details as they were when the order was placed.
    shipping_address = models.JSONField(default=dict, blank=True)
    notes = models.TextField(blank=True, default="")
    # Who ordered, as it was at the time (name, email, phone).
    contact = models.JSONField(default=dict, blank=True)
    # A repeated checkout submission returns the same order.
    idempotency_key = models.CharField(max_length=64, blank=True, default="")
    # Unused since guest checkout was removed; kept so existing rows and the
    # applied migration stay intact.
    access_key = models.CharField(max_length=64, blank=True, default="", editable=False)
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.STORE)
    source_id = models.CharField(max_length=100, blank=True, default="")
    placed_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "طلب"
        verbose_name_plural = "الطلبات"
        ordering = ["-placed_at"]
        indexes = [
            models.Index(fields=["placed_at"]),
            models.Index(fields=["status"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "source_id"],
                condition=~models.Q(source_id=""),
                name="unique_order_source_identity",
            ),
            models.UniqueConstraint(
                fields=["customer", "idempotency_key"],
                condition=~models.Q(idempotency_key=""),
                name="unique_order_submission",
            ),
        ]

    def __str__(self):
        return f"#{self.number}"


class OrderCounter(models.Model):
    """Single row handing out sequential order numbers under a row lock."""

    last = models.PositiveIntegerField(default=1000)

    class Meta:
        verbose_name = "عداد الطلبات"
        verbose_name_plural = "عداد الطلبات"


class OrderEvent(models.Model):
    """Timeline of an order: placed, status changes, payments, notes."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=20)
    before = models.CharField(max_length=40, blank=True, default="")
    after = models.CharField(max_length=40, blank=True, default="")
    note = models.TextField(blank=True, default="")
    actor = models.CharField(max_length=200)
    role = models.CharField(max_length=20, blank=True, default="")
    created_at = models.DateTimeField()

    class Meta:
        verbose_name = "حدث طلب"
        verbose_name_plural = "سجل الطلبات"
        ordering = ["created_at", "id"]


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    # Links for reporting; the snapshot below is what was actually sold.
    product = models.ForeignKey(
        "catalog.Product", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="order_items",
    )
    variant = models.ForeignKey(
        "catalog.Variant", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="order_items",
    )
    title_ar = models.TextField()
    title_en = models.TextField(blank=True, default="")
    options = models.JSONField(default=list, blank=True)
    sku = models.CharField(max_length=100, blank=True, default="")
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    customization = models.JSONField(null=True, blank=True)
    customization_charge = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        verbose_name = "منتج في طلب"
        verbose_name_plural = "منتجات الطلبات"
        indexes = [models.Index(fields=["product"])]


class Payment(models.Model):
    """A money movement on an order: a payment or a refund."""

    class Kind(models.TextChoices):
        PAYMENT = "payment"
        REFUND = "refund"

    class Status(models.TextChoices):
        PENDING = "pending"
        SUCCEEDED = "succeeded"
        FAILED = "failed"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="payments")
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.PAYMENT)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    method = models.CharField(max_length=40, blank=True, default="")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    reference = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField()

    class Meta:
        verbose_name = "دفعة"
        verbose_name_plural = "المدفوعات"
        constraints = [
            models.UniqueConstraint(
                fields=["reference"],
                condition=models.Q(method="paymob_card", kind="payment") & ~models.Q(reference=""),
                name="unique_paymob_transaction",
            ),
        ]


class PaymobCheckout(models.Model):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="paymob_checkout")
    provider_order_id = models.PositiveBigIntegerField(unique=True)
    client_secret = models.TextField(editable=False)
    integration_ids = models.JSONField()
    expires_at = models.DateTimeField(db_index=True)



class SavedBag(models.Model):
    """A signed-in customer's bag and wishlist, so they follow the account
    across devices. Lines keep the storefront cart format."""

    customer = models.OneToOneField(Customer, on_delete=models.CASCADE, related_name="bag")
    cart = models.JSONField(default=list, blank=True)
    wishlist = models.JSONField(default=list, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "سلة محفوظة"
        verbose_name_plural = "السلال المحفوظة"


class EmailCode(models.Model):
    """A one-time 6-digit code sent to a customer's email.

    "verify" proves a new account's email before it can sign in; "reset" lets
    a customer who forgot their password choose a new one. Only a keyed hash
    of the code is stored. A new code replaces the customer's earlier ones of
    the same purpose; each code expires and allows a few wrong attempts.
    """

    class Purpose(models.TextChoices):
        VERIFY = "verify", "Email verification"
        RESET = "reset", "Password reset"

    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="email_codes")
    purpose = models.CharField(max_length=10, choices=Purpose.choices)
    code_hash = models.CharField(max_length=64)
    attempts = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "رمز بريد"
        verbose_name_plural = "رموز البريد"
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["customer", "purpose", "created_at"])]


class ContactMessage(models.Model):
    """A message sent from the storefront's Contact us form, read by staff
    in Admin › Messages."""

    name = models.CharField(max_length=80)
    email = models.EmailField(max_length=120)
    phone = models.CharField(max_length=20)
    country = models.CharField(max_length=40)
    message = models.TextField(max_length=1500)
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at", "-id")
