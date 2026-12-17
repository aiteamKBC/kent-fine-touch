"""Staff accounts: Django users with exactly one store role.

Roles are SUPER_ADMIN and ADMIN (the removed EDITOR role does not exist).
Super Admins also get Django Administration (is_staff + is_superuser);
Admins work only in the store administration.
"""

from django.conf import settings
from django.db import models


class StaffProfile(models.Model):
    class Role(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "مدير عام"
        ADMIN = "ADMIN", "مدير"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="staff"
    )
    role = models.CharField("الدور", max_length=20, choices=Role.choices)
    # The administration sections an Admin may open (keys of
    # kent.permissions.SECTIONS). None: every section. Super Admins always
    # have everything, whatever is stored here.
    sections = models.JSONField("الأقسام", null=True, blank=True, default=None)
    failed_logins = models.PositiveIntegerField("محاولات دخول خاطئة", default=0)
    locked_until = models.DateTimeField("مقفول حتى", null=True, blank=True)

    class Meta:
        verbose_name = "صلاحية الموظف"
        verbose_name_plural = "صلاحيات الموظفين"

    def __str__(self):
        return f"{self.user.get_username()} ({self.get_role_display()})"

    def save(self, *args, **kwargs):
        # Django Administration is for Super Admins only.
        super_admin = self.role == self.Role.SUPER_ADMIN
        if self.user.is_staff != super_admin or self.user.is_superuser != super_admin:
            self.user.is_staff = self.user.is_superuser = super_admin
            self.user.save(update_fields=["is_staff", "is_superuser"])
        super().save(*args, **kwargs)


class StaffInvitation(models.Model):
    """A one-time link a Super Admin sends to a new staff member.

    The link has no expiry (owner decision): it works until it is used or a
    Super Admin cancels it. Only a random nonce is stored; the link itself is
    an HMAC of it with the server secret, so the database alone cannot be
    turned back into a working link.
    """

    email = models.EmailField("البريد الإلكتروني")
    role = models.CharField("الدور", max_length=20, choices=StaffProfile.Role.choices)
    # Sections the new Admin gets (None: every section).
    sections = models.JSONField("الأقسام", null=True, blank=True, default=None)
    nonce = models.CharField(max_length=64, editable=False)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+", verbose_name="أرسلها",
    )
    # Who sent it, as written in the audit history (kept if the account changes).
    invited_by_actor = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField("أُرسلت", auto_now_add=True)
    accepted_at = models.DateTimeField("قُبلت", null=True, blank=True)
    accepted_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name="+", verbose_name="الحساب",
    )
    revoked_at = models.DateTimeField("أُلغيت", null=True, blank=True)

    class Meta:
        verbose_name = "دعوة موظف"
        verbose_name_plural = "دعوات الموظفين"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.email} ({self.get_role_display()})"

    @property
    def pending(self):
        return self.accepted_at is None and self.revoked_at is None


class RequestCount(models.Model):
    """Requests from one address to one sign-in or contact door in one time
    window (kent/throttle.py). Kept in the database so every server process
    shares the count."""

    key = models.CharField(max_length=200, unique=True)
    count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        verbose_name = "عدد المحاولات"
        verbose_name_plural = "أعداد المحاولات"
