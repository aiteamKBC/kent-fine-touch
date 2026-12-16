"""Staff permissions. Mirrors frontend/src/lib/permissions.ts exactly.

Roles are exactly SUPER_ADMIN and ADMIN. The removed EDITOR role is never
accepted (historical audit entries that name it are kept unchanged).
"""

from rest_framework.exceptions import NotAuthenticated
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
# Super Admins always have everything. frontend/src/lib/permissions.ts mirrors it.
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


def require(permission, sign_in_first=False):
    """DRF permission class requiring a staff member with `permission` (their
    role, and for an Admin the sections a Super Admin granted). With
    sign_in_first, a request with no staff member at all is answered 401
    (sign in) rather than 403 (not allowed)."""

    class Required(BasePermission):
        def has_permission(self, request, view):
            principal = request.user
            role = getattr(principal, "role", None)
            if sign_in_first and not role:
                raise SignedOut()
            granted = getattr(principal, "staff_permissions", None)
            return bool(principal and role and granted is not None and permission in granted)

    Required.__name__ = f"Require[{permission}]"
    return Required


class Closed(BasePermission):
    """The default for views that declare no permission: nobody. Every view
    says who may call it (AllowAny, IsCustomer or require(...)), so nothing
    becomes public by accident."""

    def has_permission(self, request, view):
        return False


class SignedOut(NotAuthenticated):
    default_detail = "Sign in first / سجّل الدخول أولًا"
    default_code = "signed_out"


class IsCustomer(BasePermission):
    """A signed-in store customer (from the signed customer cookie). Without
    one the reply is 401 "signed_out", so the interface can ask to sign in."""

    def has_permission(self, request, view):
        if request.user and getattr(request.user, "customer_id", None):
            return True
        raise SignedOut()
