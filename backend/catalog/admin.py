from django.contrib import admin

from kent.admin_tools import ReadOnlyAdmin, ReadOnlyInline

from .models import AuditEntry, CollectionOrder, Product, ProductImage, Variant


class VariantInline(ReadOnlyInline):
    model = Variant
    fields = ("id", "options", "sku", "price", "inventory", "tracker", "policy", "incomplete")


class ImageInline(ReadOnlyInline):
    model = ProductImage
    fields = ("position", "url", "alt", "kind")


@admin.register(Product)
class ProductAdmin(ReadOnlyAdmin):
    list_display = ("title_ar", "handle", "category", "status", "deleted_at", "updated_at")
    list_filter = ("category", "status", "translation")
    search_fields = ("title_ar", "title_en", "handle", "id")
    exclude = ("source",)  # private Shopify rows
    inlines = [VariantInline, ImageInline]


@admin.register(CollectionOrder)
class CollectionOrderAdmin(ReadOnlyAdmin):
    list_display = ("key", "updated_at", "updated_by")


@admin.register(AuditEntry)
class AuditEntryAdmin(ReadOnlyAdmin):
    list_display = ("timestamp", "entity", "entity_id", "action", "role", "actor")
    list_filter = ("entity", "action", "role")
    search_fields = ("entity_id", "actor")
    date_hierarchy = "timestamp"
