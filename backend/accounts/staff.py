"""Staff management for the Super Admin.

- Members: list, change role, deactivate or reactivate, unlock, set a new
  password, or delete the account for good (the history keeps the name, as
  every entry stores it as text).
- Invitations: a one-time link for a new staff member, with no expiry
  (owner decision); it works until it is used or cancelled.
- Every staff member can change their own name and password.

- Each Admin has the sections a Super Admin ticked (kent.permissions.SECTIONS).

Guards (accounts.rules, shared with Django Administration):
- Nobody can change their own role, deactivate or delete themselves.
- There is always at least one active Super Admin.
- Every change is written to the audit history (never a password).
"""

import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from catalog.records import iso, record_audit
from kent import browser_session as sessions
from kent.permissions import require

from .api import person_name, staff_dto
from .models import StaffInvitation, StaffProfile
from .rules import (
    StaffRuleError, admin_sections, check_change, check_delete, effective_sections, write_audit,
)

Role = StaffProfile.Role
NAME_LIMIT = 150


def error(message, code, status, **extra):
    return Response({"error": message, "code": code, **extra}, status=status)


def body(request):
    return request.data if isinstance(request.data, dict) else {}


def audit(request, action, entity_id, **details):
    write_audit(role=request.user.role, actor=request.user.actor, action=action,
                entity_id=entity_id, **details)


def rule_error(e):
    return error(e.message, e.code, 400 if e.code == "no_sections" else 409,
                 **({"fields": {"sections": [e.message]}} if e.code == "no_sections" else {}))


def requested_sections(data, role, current=None):
    """Sections for an Admin from the request (a list of section keys); None
    for a Super Admin. Missing: keep `current`, or every section."""
    if role != Role.ADMIN:
        return None
    raw = data.get("sections")
    if raw is None:
        return current
    if not isinstance(raw, list):
        raise StaffRuleError(("no_sections", "اختر قسمًا واحدًا على الأقل للمدير."))
    return admin_sections(raw)


def display_name(user):
    return person_name(user)


# ---------- Data ----------
def member_dto(user, me=None):
    profile = user.staff
    return {
        "id": user.pk,
        "name": display_name(user),
        "firstName": user.first_name,
        "lastName": user.last_name,
        "username": user.get_username(),
        "email": user.email,
        "role": profile.role,
        "sections": effective_sections(profile),
        "active": user.is_active,
        "locked": bool(profile.locked_until and profile.locked_until > timezone.now()),
        "lastLogin": iso(user.last_login),
        "joined": iso(user.date_joined),
        "self": me is not None and user.pk == me.pk,
    }


def invitation_token(invitation):
    digest = salted_hmac(
        "kent.staff-invitation", f"{invitation.pk}:{invitation.nonce}", algorithm="sha256"
    ).hexdigest()
    return f"{invitation.pk}.{digest}"


def invitation_dto(invitation):
    return {
        "id": invitation.pk,
        "email": invitation.email,
        "role": invitation.role,
        "sections": effective_sections(invitation),
        "invitedBy": display_name(invitation.invited_by) if invitation.invited_by else "",
        "createdAt": iso(invitation.created_at),
        "token": invitation_token(invitation),
    }


def find_invitation(token, lock=False):
    """The invitation a link names, or None for a link that is not real."""
    pk, _, digest = str(token).partition(".")
    if not pk.isdigit() or len(digest) != 64:
        return None
    # PostgreSQL refuses to lock a row joined to an optional one (invited_by),
    # so the locked read has no join. SQLite ignores locks and hides this.
    rows = StaffInvitation.objects.select_for_update() if lock \
        else StaffInvitation.objects.select_related("invited_by")
    invitation = rows.filter(pk=int(pk)).first()
    if not invitation or not constant_time_compare(invitation_token(invitation), token):
        return None
    return invitation


def staff_accounts():
    return get_user_model().objects.select_related("staff").filter(staff__isnull=False)


def email_taken(email):
    return get_user_model().objects.filter(email__iexact=email).first() or (
        get_user_model().objects.filter(username__iexact=email).first()
    )


def password_problems(password, user):
    try:
        validate_password(password, user=user)
    except ValidationError as e:
        return list(e.messages)
    return []


# ---------- Members and invitations ----------
@api_view(["GET"])
@permission_classes([require("staff:write")])
def members(request):
    me = request.user.user
    accounts = sorted(
        staff_accounts(),
        key=lambda u: (not u.is_active, u.staff.role != Role.SUPER_ADMIN, display_name(u).lower()),
    )
    pending = StaffInvitation.objects.select_related("invited_by").filter(
        accepted_at__isnull=True, revoked_at__isnull=True
    )
    return Response({
        "members": [member_dto(u, me) for u in accounts],
        "invitations": [invitation_dto(i) for i in pending],
    })


@api_view(["POST"])
@permission_classes([require("staff:write")])
def invite(request):
    data = body(request)
    email = str(data.get("email") or "").strip().lower()[:254]
    role = str(data.get("role") or "")
    fields = {}
    try:
        validate_email(email)
    except ValidationError:
        fields["email"] = ["اكتب بريدًا إلكترونيًا صحيحًا."]
    if role not in Role.values:
        fields["role"] = ["اختر الدور."]
    if fields:
        return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400, fields=fields)
    try:
        sections = requested_sections(data, role)
    except StaffRuleError as e:
        return rule_error(e)
    with transaction.atomic():
        existing = email_taken(email)
        if existing is not None:
            inactive = hasattr(existing, "staff") and not existing.is_active
            return error(
                "This email already has a staff account / لهذا البريد حساب موظف بالفعل",
                "inactive_member" if inactive else "member", 409,
                fields={"email": [
                    "لهذا البريد حساب موقوف. أعد تفعيله من قائمة الموظفين."
                    if inactive else "لهذا البريد حساب موظف بالفعل."
                ]},
            )
        if StaffInvitation.objects.filter(
            email__iexact=email, accepted_at__isnull=True, revoked_at__isnull=True
        ).exists():
            return error(
                "There is already a pending invitation for this email / توجد دعوة معلقة لهذا البريد",
                "invited", 409,
                fields={"email": ["توجد دعوة معلقة لهذا البريد. انسخ رابطها من قائمة الدعوات."]},
            )
        invitation = StaffInvitation.objects.create(
            email=email, role=role, sections=sections, nonce=secrets.token_hex(32),
            invited_by=request.user.user, invited_by_actor=request.user.actor,
        )
        audit(request, "invite", f"invitation:{invitation.pk}", email=email, staffRole=role,
              sections=effective_sections(invitation))
    return Response({"invitation": invitation_dto(invitation)}, status=201)


@api_view(["POST"])
@permission_classes([require("staff:write")])
def revoke(request, pk):
    with transaction.atomic():
        invitation = StaffInvitation.objects.select_for_update().filter(pk=pk).first()
        if not invitation:
            return error("Invitation not found / الدعوة غير موجودة", "not_found", 404)
        if not invitation.pending:
            return error("This invitation is no longer pending / لم تعد هذه الدعوة معلقة", "not_pending", 409)
        invitation.revoked_at = timezone.now()
        invitation.save(update_fields=["revoked_at"])
        audit(request, "invite_revoked", f"invitation:{invitation.pk}", email=invitation.email)
    return Response({"revoked": True})


@api_view(["POST"])
@permission_classes([require("staff:write")])
def member(request, pk):
    data = body(request)
    action = str(data.get("action") or "")
    me = request.user.user
    with transaction.atomic():
        user = staff_accounts().select_for_update().filter(pk=pk).first()
        if not user:
            return error("Staff member not found / الموظف غير موجود", "not_found", 404)
        profile = user.staff
        is_self = me is not None and me.pk == user.pk
        if is_self and action in ("role", "deactivate", "password", "delete"):
            return error(
                "You cannot change this on your own account / لا يمكنك تغيير ذلك في حسابك",
                "self", 409,
            )
        if action == "delete":
            # Removes the account for good. The history keeps their name and
            # what they did, since every entry stores it as text.
            try:
                check_delete(me, user)
            except StaffRuleError as e:
                return rule_error(e)
            audit(request, "deleted", user.pk, username=user.get_username(),
                  name=display_name(user), staffRole=profile.role)
            user.delete()
            return Response({"deleted": True})
        if action == "role":
            # The role, and for an Admin the sections they may open.
            role = str(data.get("role") or "")
            if role not in Role.values:
                return error("Choose a role / اختر الدور", "invalid", 400, fields={"role": ["اختر الدور."]})
            try:
                check_change(me, user, role=role)
                current = profile.sections if profile.role == Role.ADMIN else None
                sections = requested_sections(data, role, current)
            except StaffRuleError as e:
                return rule_error(e)
            before = (profile.role, effective_sections(profile))
            profile.role, profile.sections = role, sections
            after = (role, effective_sections(profile))
            if before != after:
                profile.save()
                audit(request, "role" if before[0] != role else "sections", user.pk,
                      username=user.get_username(), before=before[0], after=role,
                      sectionsBefore=before[1], sectionsAfter=after[1])
        elif action in ("deactivate", "activate"):
            active = action == "activate"
            if user.is_active != active:
                try:
                    check_change(me, user, active=active)
                except StaffRuleError as e:
                    return rule_error(e)
                user.is_active = active
                user.save(update_fields=["is_active"])
                audit(request, action, user.pk, username=user.get_username())
        elif action == "unlock":
            if profile.failed_logins or profile.locked_until:
                profile.failed_logins = 0
                profile.locked_until = None
                profile.save(update_fields=["failed_logins", "locked_until"])
                audit(request, "unlock", user.pk, username=user.get_username())
        elif action == "password":
            password = str(data.get("password") or "")
            problems = password_problems(password, user)
            if problems:
                return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid", 400,
                             fields={"password": problems})
            # A new password also ends that person's open sessions.
            user.set_password(password)
            user.save(update_fields=["password"])
            profile.failed_logins = 0
            profile.locked_until = None
            profile.save(update_fields=["failed_logins", "locked_until"])
            audit(request, "password_reset", user.pk, username=user.get_username())
        else:
            return error("Unknown action / إجراء غير معروف", "invalid", 400)
    user.refresh_from_db()
    return Response({"member": member_dto(user, me)})


# ---------- The signed-in staff member ----------
def name_problems(first, last):
    """Problems with a first and last name, by field (empty when fine)."""
    fields = {}
    if not first:
        fields["firstName"] = ["اكتب الاسم الأول."]
    elif len(first) > NAME_LIMIT:
        fields["firstName"] = ["الاسم طويل جدًا."]
    elif "@" in first:
        fields["firstName"] = ["اكتب اسمك هنا، لا البريد الإلكتروني."]
    if len(last) > NAME_LIMIT:
        fields["lastName"] = ["الاسم طويل جدًا."]
    elif "@" in last:
        fields["lastName"] = ["اكتب اسم العائلة هنا، لا البريد الإلكتروني."]
    return fields


@api_view(["POST"])
@permission_classes([AllowAny])
def my_profile(request):
    """The signed-in staff member changes the name the dashboard shows."""
    me = request.user.user
    if me is None:
        return error("Sign in with a staff account / سجّل الدخول بحساب موظف", "signed_out", 401)
    data = body(request)
    first = str(data.get("firstName") or "").strip()
    last = str(data.get("lastName") or "").strip()
    if fields := name_problems(first, last):
        return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400, fields=fields)
    before = display_name(me)
    if (me.first_name, me.last_name) != (first, last):
        me.first_name, me.last_name = first, last
        me.save(update_fields=["first_name", "last_name"])
        audit(request, "profile_changed", me.pk, username=me.get_username(),
              before=before, after=display_name(me))
    return Response({"staff": staff_dto(me)})


@api_view(["POST"])
@permission_classes([AllowAny])
def my_password(request):
    me = request.user.user
    if me is None:
        return error("Sign in with a staff account / سجّل الدخول بحساب موظف", "signed_out", 401)
    data = body(request)
    if not me.check_password(str(data.get("current") or "")):
        return error("The current password is incorrect / كلمة المرور الحالية غير صحيحة", "current", 400,
                     fields={"current": ["كلمة المرور الحالية غير صحيحة."]})
    new = str(data.get("new") or "")
    problems = password_problems(new, me)
    if problems:
        return error("Choose a stronger password / اختر كلمة مرور أقوى", "invalid", 400, fields={"new": problems})
    me.set_password(new)
    me.save(update_fields=["password"])
    audit(request, "password_changed", me.pk, username=me.get_username())
    # The new session key keeps this browser signed in; other sessions end.
    return sessions.sign_in_staff(Response({"staff": staff_dto(me)}), me)


# ---------- Accepting an invitation (no staff session) ----------
def invitation_state(invitation):
    if invitation is None:
        return error("This invitation link is not valid / رابط الدعوة غير صالح", "invalid", 404)
    if invitation.revoked_at:
        return error("This invitation was cancelled / أُلغيت هذه الدعوة", "revoked", 410)
    if invitation.accepted_at:
        return error("This invitation was already used / استُخدمت هذه الدعوة بالفعل", "used", 410)
    return None


@api_view(["GET"])
@permission_classes([AllowAny])
def invitation(request, token):
    found = find_invitation(token)
    if problem := invitation_state(found):
        return problem
    return Response({"invitation": {
        "email": found.email,
        "role": found.role,
        "invitedBy": display_name(found.invited_by) if found.invited_by else "",
    }})


@api_view(["POST"])
@permission_classes([AllowAny])
def accept(request, token):
    data = body(request)
    first = str(data.get("firstName") or "").strip()
    last = str(data.get("lastName") or "").strip()
    password = str(data.get("password") or "")
    with transaction.atomic():
        found = find_invitation(token, lock=True)
        if problem := invitation_state(found):
            return problem
        if email_taken(found.email) is not None:
            return error("This email already has a staff account / لهذا البريد حساب موظف بالفعل", "member", 409)
        fields = name_problems(first, last)
        User = get_user_model()
        candidate = User(username=found.email, email=found.email, first_name=first, last_name=last)
        if problems := password_problems(password, candidate):
            fields["password"] = problems
        if fields:
            return error("Check the highlighted fields / راجع الحقول المحددة", "invalid", 400, fields=fields)
        user = User.objects.create_user(
            found.email, found.email, password, first_name=first, last_name=last
        )
        StaffProfile.objects.create(
            user=user, role=found.role,
            sections=found.sections if found.role == Role.ADMIN else None,
        )
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        found.accepted_at = timezone.now()
        found.accepted_user = user
        found.save(update_fields=["accepted_at", "accepted_user"])
        record_audit("staff", str(user.pk), {
            "entity": "staff",
            "id": str(user.pk),
            "action": "invite_accepted",
            "role": found.role,
            "actor": f"staff:{user.get_username()}",
            "timestamp": timezone.now().isoformat(),
            "username": user.get_username(),
            "invitation": found.pk,
            "invitedBy": found.invited_by_actor,
        })
        user = User.objects.select_related("staff").get(pk=user.pk)
    return sessions.sign_in_staff(Response({"staff": staff_dto(user)}, status=201), user)
