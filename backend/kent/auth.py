"""Who is calling: identity from Django's own signed cookies
(kent/browser_session.py).

Every request gets a principal, an anonymous one for public pages, so each
view's permission check (AllowAny, IsCustomer or require(...)) decides. POST,
PUT and DELETE must come from a page on this site (the Origin check), except
the payment provider's webhook (settings.KENT_ORIGIN_EXEMPT).
"""

import uuid
from dataclasses import dataclass

from django.conf import settings
from rest_framework import authentication, exceptions

from .permissions import permissions_for


@dataclass(frozen=True)
class Principal:
    role: str | None  # None: no staff member (a shopper or a customer)
    customer_id: uuid.UUID | None = None
    # A signed-in staff account (None for the development role preview).
    user: object | None = None

    @property
    def is_authenticated(self):
        return True

    @property
    def staff_permissions(self):
        # A real account: its role and granted sections, read from the database
        # on every request. The development preview: the role's full set.
        if self.user is not None:
            return permissions_for(self.user.staff.role, self.user.staff.sections)
        return permissions_for(self.role)

    @property
    def actor(self):
        if self.user is not None:
            return f"staff:{self.user.get_username()}"
        if self.role:
            return f"local-preview:{self.role}"
        return f"customer:{self.customer_id}" if self.customer_id else "storefront"


class BrowserAuthentication(authentication.BaseAuthentication):
    def authenticate(self, request):
        from . import browser_session as sessions

        if request.method not in ("GET", "HEAD", "OPTIONS") and request.path not in settings.KENT_ORIGIN_EXEMPT:
            if not sessions.same_origin(request):
                raise exceptions.PermissionDenied("Forbidden / غير مسموح")
        user = sessions.staff_from_cookie(request)
        role = user.staff.role if user is not None else sessions.preview_role(request)
        return (Principal(role, sessions.customer_from_cookie(request), user), None)

    def authenticate_header(self, request):
        # A 401 (not 403) when a sign-in is needed.
        return "Session"
