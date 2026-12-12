"""Server-to-server authentication.

The storefront/admin server (Next.js) calls this API from the server side
with `Authorization: Service <KENT_SERVICE_TOKEN>`. Staff requests also carry
`X-Kent-Staff-Role`, the role that server verified from its signed session;
customer requests carry `X-Kent-Customer`, the customer ID it verified from
the customer's signed session cookie.
The token never reaches browsers, and the API listens on localhost during
development. Production staff authentication (Django users and sessions)
replaces the role header later; the permission checks stay the same.
"""

import hmac
import uuid
from dataclasses import dataclass

from django.conf import settings
from rest_framework import authentication, exceptions

from .permissions import ROLES, permissions_for


@dataclass(frozen=True)
class ServicePrincipal:
    role: str | None  # None: public storefront request (no staff session)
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


class ServiceAuthentication(authentication.BaseAuthentication):
    keyword = "Service"

    def authenticate(self, request):
        header = request.headers.get("Authorization", "")
        if not header.startswith(f"{self.keyword} "):
            return None
        token = header[len(self.keyword) + 1 :].strip()
        if not hmac.compare_digest(token, settings.KENT_SERVICE_TOKEN):
            raise exceptions.AuthenticationFailed("Invalid service token")
        role = request.headers.get("X-Kent-Staff-Role") or None
        if role is not None and role not in ROLES:
            # Unknown or removed roles (including EDITOR) are rejected.
            raise exceptions.AuthenticationFailed("Unknown staff role")
        user = None
        if staff_id := request.headers.get("X-Kent-Staff-Id"):
            # A real staff account: the role always comes from the database,
            # so a deactivated account or a changed role takes effect at once.
            from django.contrib.auth import get_user_model

            user = (
                get_user_model()
                .objects.select_related("staff")
                .filter(pk=staff_id if staff_id.isdigit() else None, is_active=True, staff__isnull=False)
                .first()
            )
            # The session key changes with the password, so a password change
            # (or a reset by a Super Admin) ends the other open sessions.
            session = request.headers.get("X-Kent-Staff-Session", "")
            if user is None or not hmac.compare_digest(session, user.get_session_auth_hash()):
                raise exceptions.AuthenticationFailed("Staff account unavailable")
            role = user.staff.role
        customer = request.headers.get("X-Kent-Customer") or None
        if customer is not None:
            try:
                customer = uuid.UUID(customer)
            except ValueError:
                raise exceptions.AuthenticationFailed("Invalid customer")
        return (ServicePrincipal(role, customer, user), None)

    def authenticate_header(self, request):
        return self.keyword
