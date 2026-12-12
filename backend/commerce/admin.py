from django.contrib import admin

from kent.admin_tools import ReadOnlyAdmin, ReadOnlyInline

from .models import Address, Customer, Order, OrderEvent, OrderItem, Payment


class AddressInline(ReadOnlyInline):
    model = Address
    fields = ("name", "phone", "line1", "line2", "city", "governorate", "is_default")


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    """Read only, except blocking or unblocking an account."""

    list_display = ("email", "first_name", "last_name", "phone", "is_active", "source", "created_at")
    list_filter = ("is_active", "source")
    search_fields = ("email", "first_name", "last_name", "phone")
    fields = (
        "email", "first_name", "last_name", "phone", "source", "is_active",
        "email_verified", "failed_logins", "locked_until", "last_login_at", "created_at",
    )
    readonly_fields = (
        "email", "first_name", "last_name", "phone", "source", "email_verified",
        "failed_logins", "last_login_at", "created_at",
    )
    inlines = [AddressInline]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class ItemInline(ReadOnlyInline):
    model = OrderItem
    fields = ("title_ar", "options", "quantity", "unit_price", "customization", "line_total")


class EventInline(ReadOnlyInline):
    model = OrderEvent
    fields = ("created_at", "kind", "before", "after", "actor", "note")


class PaymentInline(ReadOnlyInline):
    model = Payment
    fields = ("created_at", "kind", "status", "method", "amount", "reference")


@admin.register(Order)
class OrderAdmin(ReadOnlyAdmin):
    list_display = ("number", "placed_at", "customer", "status", "payment_status", "total")
    list_filter = ("status", "payment_status", "source")
    search_fields = ("number", "contact__name", "contact__email", "contact__phone")
    date_hierarchy = "placed_at"
    inlines = [ItemInline, PaymentInline, EventInline]
