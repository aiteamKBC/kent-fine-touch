"""Staff sign-in for the store administration."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.db.models import F, Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from kent import browser_session as sessions
from kent.permissions import permissions_for

LOCK_AFTER = 5
LOCK_FOR = timedelta(minutes=15)
_dummy_hash = None


def dummy_hash():
    """A fixed hash checked when no account matches, so an unknown name takes
    as long as a wrong password (computed once, not on every attempt)."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = make_password("timing-equaliser")
    return _dummy_hash


def person_name(user):
    """First and last name as typed, leaving out a part that holds an email
    (a browser can fill one into a name box); the username when none is left."""
    parts = [p.strip() for p in (user.first_name, user.last_name)]
    return " ".join(p for p in parts if p and "@" not in p) or user.get_username()


def first_name(user):
    first = (user.first_name or "").strip()
    return first if first and "@" not in first else person_name(user)


def staff_dto(user):
    profile = user.staff
    return {
        "id": user.pk,
        "username": user.get_username(),
        "name": person_name(user),
        # For the greeting on the dashboard home.
        "firstName": first_name(user),
        # As saved, for editing one's own profile (never an email).
        "lastName": "" if "@" in (user.last_name or "") else (user.last_name or "").strip(),
        "email": user.email,
        "role": profile.role,
        # What this person may do (role plus the sections granted to an Admin),
        # so the administration shows exactly the sections the API allows.
        "permissions": sorted(permissions_for(profile.role, profile.sections)),
    }


def attempt_login(login_name, password):
    """Checks a staff sign-in, for the store administration and for Django
    Administration alike: the same accounts, the same five-attempt lock.

    Returns (user, None) or (None, "credentials" | "locked")."""
    login_name = str(login_name or "").strip()[:254]
    password = str(password or "")
    user = (
        get_user_model()
        .objects.select_related("staff")
        .filter(Q(username__iexact=login_name) | Q(email__iexact=login_name), is_active=True, staff__isnull=False)
        .first()
        if login_name
        else None
    )
    if not user:
        check_password(password, dummy_hash())
        return None, "credentials"
    profile = user.staff
    now = timezone.now()
    if profile.locked_until and profile.locked_until > now:
        return None, "locked"
    if not user.check_password(password):
        # Counted in the database, so attempts sent at the same time all count
        # (a read-then-save counter could lose them and never lock).
        Profile = type(profile)
        Profile.objects.filter(pk=profile.pk).update(failed_logins=F("failed_logins") + 1)
        Profile.objects.filter(pk=profile.pk, failed_logins__gte=LOCK_AFTER).update(
            failed_logins=0, locked_until=now + LOCK_FOR
        )
        return None, "credentials"
    profile.failed_logins = 0
    profile.locked_until = None
    profile.save(update_fields=["failed_logins", "locked_until"])
    user.last_login = now
    user.save(update_fields=["last_login"])
    return user, None


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    data = request.data if isinstance(request.data, dict) else {}
    user, problem = attempt_login(data.get("username"), data.get("password"))
    if problem == "locked":
        return Response(
            {"error": "Too many attempts. Try again in 15 minutes. / محاولات كثيرة. حاول بعد 15 دقيقة.", "code": "locked"},
            status=429,
        )
    if user is None:
        return Response(
            {"error": "Incorrect username or password / اسم المستخدم أو كلمة المرور غير صحيحة", "code": "credentials"},
            status=401,
        )
    return sessions.sign_in_staff(Response({"staff": staff_dto(user)}), user)


@api_view(["GET"])
@permission_classes([AllowAny])
def me(request):
    """The signed-in staff member (from the kent-staff cookie)."""
    user = getattr(request.user, "user", None)
    if not user:
        role = getattr(request.user, "role", None)
        if role and sessions.preview_role(request) == role:
            # Development role preview (DEBUG, localhost): no account.
            return Response({"staff": None, "preview": {"role": role, "permissions": sorted(permissions_for(role))}})
        if request.headers.get("X-Kent-Guest-Ok") == "1":
            # The dashboard asks on every load: a quiet answer, not a 401.
            return Response({"staff": None})
        return Response({"error": "Signed out / تم تسجيل الخروج", "code": "signed_out"}, status=401)
    return Response({"staff": staff_dto(user)})


@api_view(["POST"])
@permission_classes([AllowAny])
def logout(request):
    """Signs this browser out of the dashboard (and ends a role preview)."""
    return sessions.sign_out_staff(Response({"ok": True}))


@api_view(["POST"])
@permission_classes([AllowAny])
def renew_session(request):
    """Keeps an open dashboard signed in: a fresh 8 hours, as long as the
    account is still active and its password unchanged."""
    user = getattr(request.user, "user", None)
    if not user:
        return Response({"renewed": False, "code": "signed_out"}, status=401)
    return sessions.sign_in_staff(Response({"renewed": True}), user)


@api_view(["POST", "DELETE"])
@permission_classes([AllowAny])
def preview(request):
    """Development only (DEBUG, on localhost): view the dashboard as a role
    without an account. Never available on the live site."""
    from kent.permissions import ROLES

    response = Response({"ok": True})
    if request.method == "DELETE":
        # Leaving the preview keeps a real staff sign-in.
        return sessions.end_preview(response)
    if not sessions.preview_allowed(request):
        return Response({"error": "Unavailable"}, status=403)
    role = request.data.get("role") if isinstance(request.data, dict) else None
    if role not in ROLES:
        return Response({"error": "Invalid role / دور غير صالح"}, status=400)
    return sessions.set_preview(response, role)
