"""Rules for changing staff accounts, shared by the two places a Super Admin
manages staff: Admin › Staff in the store administration (accounts.staff) and
Django Administration (accounts.admin). Both call these functions, so a change
gives the same result whichever door it comes through.

- Nobody changes their own role or deactivates themselves.
- There is always at least one active Super Admin.
- Every change is written to the audit history (never a password).
"""

from django.contrib.auth import get_user_model
from django.utils import timezone

from catalog.records import record_audit
from kent.permissions import SECTIONS, clean_sections

from .models import StaffProfile

Role = StaffProfile.Role
SECTION_LABELS = {
    "orders": "الطلبات",
    "orders_status": "تغيير حالة الطلب",
    "orders_payment": "تسجيل استلام المبلغ",
    "customers": "العملاء",
    "products": "المنتجات والمجموعات",
    "design": "التصميم والمحتوى",
    "reports": "التقارير وسجل المبيعات",
}
assert set(SECTION_LABELS) == set(SECTIONS)

SELF = ("self", "لا يمكنك تغيير دورك أو إيقاف حسابك بنفسك.")
LAST_SUPER_ADMIN = (
    "last_super_admin",
    "يجب أن يبقى مدير عام نشط واحد على الأقل. عيّن مديرًا عامًا آخر أولًا.",
)
NO_SECTIONS = ("no_sections", "اختر قسمًا واحدًا على الأقل للمدير.")


class StaffRuleError(Exception):
    def __init__(self, rule):
        self.code, self.message = rule
        super().__init__(self.message)


def effective_sections(profile):
    """The sections a staff member can open, as a list (every section for a
    Super Admin, or for an Admin whose access predates per-section access)."""
    if profile is None:
        return []
    if profile.role == Role.SUPER_ADMIN or profile.sections is None:
        return list(SECTIONS)
    return clean_sections(profile.sections)


def admin_sections(values):
    """The sections to store for an Admin; at least one is required."""
    sections = clean_sections(values)
    if not sections:
        raise StaffRuleError(NO_SECTIONS)
    return sections


def other_active_super_admins(user):
    # Rows are fetched, not counted: Django drops FOR UPDATE from count(), and
    # without the lock two Super Admins removing each other could both succeed.
    return len(
        get_user_model()
        .objects.select_for_update()
        .filter(staff__role=Role.SUPER_ADMIN, is_active=True)
        .exclude(pk=user.pk)
        .values_list("pk", flat=True)
    )


def check_change(actor, user, *, role=None, active=None):
    """Raises StaffRuleError when `actor` may not give `user` this role or
    active state. Only real changes are checked."""
    profile = getattr(user, "staff", None)
    current = profile.role if profile else None
    new_role = role is not None and role != current
    deactivating = active is False and user.is_active
    if not (new_role or deactivating):
        return
    if actor is not None and actor.pk == user.pk:
        raise StaffRuleError(SELF)
    leaves_super_admin = deactivating or (new_role and role != Role.SUPER_ADMIN)
    if (
        current == Role.SUPER_ADMIN
        and user.is_active
        and leaves_super_admin
        and other_active_super_admins(user) == 0
    ):
        raise StaffRuleError(LAST_SUPER_ADMIN)


def check_delete(actor, user):
    """Raises StaffRuleError when `actor` may not delete `user`: nobody deletes
    their own account, and the last active Super Admin stays."""
    if actor is not None and actor.pk == user.pk:
        raise StaffRuleError(SELF)
    profile = getattr(user, "staff", None)
    if (
        profile is not None
        and profile.role == Role.SUPER_ADMIN
        and user.is_active
        and other_active_super_admins(user) == 0
    ):
        raise StaffRuleError(LAST_SUPER_ADMIN)


def write_audit(*, role, actor, action, entity_id, **details):
    record_audit("staff", str(entity_id), {
        "entity": "staff",
        "id": str(entity_id),
        "action": action,
        "role": role or "",
        "actor": actor,
        "timestamp": timezone.now().isoformat(),
        **details,
    })
