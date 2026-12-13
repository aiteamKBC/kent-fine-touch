"""Staff permissions. Mirrors frontend/src/lib/permissions.ts exactly.

Roles are exactly SUPER_ADMIN and ADMIN. The removed EDITOR role is never
accepted (historical audit entries that name it are kept unchanged).
"""

from rest_framework.permissions import BasePermission

ROLES = ("SUPER_ADMIN", "ADMIN")

PERMISSIONS = {
    "SUPER_ADMIN": {
        "products:read",
        "products:write",
        "content:write",
        "design:write",
        "orders:read",
        "orders:write",
        # Deleting an order (cancels it before shipping): Super Admin only.
        "orders:delete",
        "customers:read",
        # Setting a new password for a customer who forgot theirs.
        "customers:password",
        # Deleting a customer account: Super Admin only.
        "customers:delete",
        "payments:write",
        "reports:read",
        "staff:write",
        "technical:write",
    },
    "ADMIN": {
        "products:read",
        "products:write",
        "content:write",
        "design:write",
        "orders:read",
        "orders:write",
        "customers:read",
        "customers:password",
        "payments:write",
        "reports:read",
    },
}


# Sections a Super Admin grants to each Admin (Admin › Staff or Django
# Administration). Ticking every section gives exactly the Admin set above.
# Super Admins always have everything. Mirrors frontend/src/lib/permissions.ts.
SECTIONS = {
    "orders": ("orders:read",),
    "orders_status": ("orders:write",),
    "orders_payment": ("payments:write",),
    "customers": ("customers:read", "customers:password"),
    "products": ("products:read", "products:write"),
    "design": ("design:write", "content:write"),
    "reports": ("reports:read",),
}
# Changing an order's status or recording a payment needs the Orders section.
NEEDS_ORDERS = ("orders_status", "orders_payment")


def clean_sections(values):
    """Known sections in a fixed order; the order actions bring Orders with them."""
    chosen = {str(v) for v in values or ()}
    if chosen & set(NEEDS_ORDERS):
        chosen.add("orders")
    return [key for key in SECTIONS if key in chosen]


def permissions_for(role, sections=None):
    """Everything a staff member may do. `sections` None: every section (accounts
    from before per-section access, and the development role preview)."""
    if role == "SUPER_ADMIN":
        return frozenset(PERMISSIONS["SUPER_ADMIN"])
    if role != "ADMIN":
        return frozenset()
    if sections is None:
        return frozenset(PERMISSIONS["ADMIN"])
    granted = {p for key in clean_sections(sections) for p in SECTIONS[key]}
    return frozenset(granted & PERMISSIONS["ADMIN"])


def can(role, permission):
    return role in PERMISSIONS and permission in PERMISSIONS[role]


def require(permission):
    """DRF permission class requiring a staff member with `permission` (their
    role, and for an Admin the sections a Super Admin granted)."""

    class Required(BasePermission):
        def has_permission(self, request, view):
            principal = request.user
            granted = getattr(principal, "staff_permissions", None)
            return bool(
                principal
                and getattr(principal, "role", None)
                and granted is not None
                and permission in granted
            )

    Required.__name__ = f"Require[{permission}]"
    return Required


class IsCustomer(BasePermission):
    """A signed-in store customer (identity verified by the frontend server)."""

    def has_permission(self, request, view):
        return bool(request.user and getattr(request.user, "customer_id", None))
