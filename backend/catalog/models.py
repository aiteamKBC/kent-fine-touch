"""Catalog: products, variants, images, collection order and audit history.

Identities are preserved from the current data (product IDs such as
"prd_…" or "local_…", variant IDs, handles), so collection orders, carts,
wishlists and audit history keep pointing at the same records.

Fields the backend does not model yet are kept verbatim in `extra`, so no
attribute added by other work (for example office set copy) is lost.
"""

from django.db import models


class Category(models.TextChoices):
    OFFICE_SETS = "office-sets", "Office Sets"
    ACCESSORIES = "accessories", "Office Accessories"
    CRYSTAL = "crystal", "Crystal Stands"
    REVIEW = "review", "Other Products"


class Product(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "Active"
        HIDDEN = "Hidden"

    class Translation(models.TextChoices):
        MISSING = "missing"
        REVIEW = "review"
        COMPLETE = "complete"

    id = models.CharField(primary_key=True, max_length=100)
    handle = models.CharField(max_length=300, unique=True)
    title_ar = models.TextField()
    title_en = models.TextField(blank=True, default="")
    description_ar = models.TextField(blank=True, default="")
    description_en = models.TextField(blank=True, default="")
    status = models.CharField(max_length=10, choices=Status.choices)
    category = models.CharField(max_length=20, choices=Category.choices)
    type = models.CharField(max_length=200, blank=True, default="")
    attributes = models.JSONField(default=dict, blank=True)
    tags = models.JSONField(default=list, blank=True)
    translation = models.CharField(
        max_length=10, choices=Translation.choices, default=Translation.MISSING
    )
    customization = models.JSONField(default=dict, blank=True)
    # Soft delete only: deleted products stay for history and are never public.
    deleted_at = models.DateTimeField(null=True, blank=True)
    # Private migration provenance (raw Shopify rows). Never sent to clients.
    source = models.JSONField(null=True, blank=True)
    # True once staff edited the product: re-imports never overwrite it.
    edited = models.BooleanField(default=False)
    extra = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "منتج"
        verbose_name_plural = "المنتجات"
        # The order products were added (the original store order). Without
        # it PostgreSQL returns rows in no fixed order, which changed the
        # product shown first on the home category cards.
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["category", "status"]),
            models.Index(fields=["deleted_at"]),
        ]

    def __str__(self):
        return f"{self.title_ar} ({self.handle})"

    @property
    def is_public(self):
        return self.status == self.Status.ACTIVE and self.deleted_at is None


class Variant(models.Model):
    id = models.CharField(primary_key=True, max_length=100)
    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="variants"
    )
    position = models.PositiveIntegerField(default=0)
    options = models.JSONField(default=list, blank=True)
    sku = models.CharField(max_length=100, blank=True, default="")
    price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    # Negative quantities are preserved and interpreted with tracker/policy.
    inventory = models.IntegerField(default=0)
    tracker = models.CharField(max_length=100, blank=True, default="")
    policy = models.CharField(max_length=10, default="deny")
    image = models.CharField(max_length=2000, blank=True, default="")
    incomplete = models.BooleanField(default=False)

    class Meta:
        verbose_name = "متغير"
        verbose_name_plural = "المتغيرات"
        ordering = ["position"]


class ProductImage(models.Model):
    class Kind(models.TextChoices):
        PRODUCT = "product"
        DIMENSIONS = "dimensions"

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="images"
    )
    url = models.CharField(max_length=2000)
    alt = models.CharField(max_length=400, blank=True, default="")
    position = models.PositiveIntegerField(default=0)
    # Set only when staff overrode the reviewed classification.
    kind = models.CharField(
        max_length=12, choices=Kind.choices, null=True, blank=True
    )

    class Meta:
        verbose_name = "صورة منتج"
        verbose_name_plural = "صور المنتجات"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["product", "url"], name="unique_image_per_product"
            )
        ]


class CollectionOrder(models.Model):
    """Manual product order of one collection (a collection is a category)."""

    key = models.CharField(primary_key=True, max_length=20, choices=Category.choices)
    product_ids = models.JSONField(default=list)
    updated_at = models.DateTimeField()
    updated_by = models.CharField(max_length=20)

    class Meta:
        verbose_name = "ترتيب مجموعة"
        verbose_name_plural = "ترتيب المجموعات"


class AuditEntry(models.Model):
    """Append-only history of staff changes.

    `payload` holds the entry exactly as recorded (legacy full-record
    entries, field-level product entries and collection reorder entries), so
    historical entries, including those naming the removed EDITOR role, are
    preserved unchanged.
    """

    class Entity(models.TextChoices):
        PRODUCT = "product"
        COLLECTION = "collection"
        # Manual customer deletion by a Super Admin.
        CUSTOMER = "customer"
        STOREFRONT = "storefront"
        # Staff accounts and invitations (Super Admin).
        STAFF = "staff"

    entity = models.CharField(max_length=20, choices=Entity.choices)
    entity_id = models.CharField(max_length=100)
    action = models.CharField(max_length=20)
    role = models.CharField(max_length=20)
    actor = models.CharField(max_length=200)
    timestamp = models.DateTimeField()
    payload = models.JSONField()
    # Deterministic fingerprint so re-running an import never duplicates.
    fingerprint = models.CharField(max_length=64, unique=True)

    class Meta:
        verbose_name = "سجل تعديل"
        verbose_name_plural = "سجل التعديلات"
        ordering = ["timestamp", "id"]
        indexes = [models.Index(fields=["entity", "entity_id"])]


class WhatsAppSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    enabled = models.BooleanField(default=True)
    # The contact number previously published in the storefront footer.
    phone = models.CharField(max_length=15, blank=True, default="201276478888")
    message_ar = models.CharField(max_length=1000, blank=True, default="")
    message_en = models.CharField(max_length=1000, blank=True, default="")


class CustomerServiceSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    phone = models.CharField(max_length=16, default="+201021990707")
    email = models.EmailField(default="office@kentwnl.com")


class SocialLinks(models.Model):
    """The store's social media pages, shown in the footer, contact and about
    pages. An empty link hides its icon everywhere."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    instagram = models.URLField(max_length=300, blank=True, default="https://instagram.com/kentwnlegy")
    facebook = models.URLField(max_length=300, blank=True, default="https://facebook.com/Kentwnl")


class ReviewSettings(models.Model):
    """Whether the storefront shows the customer reviews section."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    enabled = models.BooleanField(default=True)


class CustomerReview(models.Model):
    """A genuine customer opinion uploaded by staff as a screenshot.

    `image` is the stored file name served at /review-images/<image>.
    """

    image = models.CharField(max_length=80)
    customer_name = models.CharField(max_length=100, blank=True, default="")
    product_name = models.CharField(max_length=150, blank=True, default="")
    visible = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("position", "id")


class HomeVideo(models.Model):
    """The single home page video (for example a 3D render of an office set).

    `video` is the stored file name served at /home-videos/<video>.
    """

    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    video = models.CharField(max_length=80, blank=True, default="")
    title = models.CharField(max_length=120, blank=True, default="")
    # A short line above the heading and a sentence under it; both optional.
    eyebrow = models.CharField(max_length=60, blank=True, default="")
    subtitle = models.CharField(max_length=200, blank=True, default="")
    enabled = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)
