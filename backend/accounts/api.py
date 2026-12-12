"""Staff sign-in for the store administration (called by the frontend server)."""

from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password, make_password
from django.db.models import F, Q
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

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


def session_key(user):
    """Ties a staff session to the account's current password: changing the
    password ends every other open session (the browser that changed it gets
    the new key)."""
    return user.get_session_auth_hash()


def staff_dto(user):
    profile = user.staff
    return {
        "id": user.pk,
        "username": user.get_username(),
        "name": user.get_full_name() or user.get_username(),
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
    return Response({"staff": staff_dto(user), "session": session_key(user)})


@api_view(["GET"])
def me(request):
    """The signed-in staff member (identified by X-Kent-Staff-Id)."""
    user = getattr(request.user, "user", None)
    if not user:
        return Response({"error": "Signed out / تم تسجيل الخروج", "code": "signed_out"}, status=401)
    return Response({"staff": staff_dto(user)})
