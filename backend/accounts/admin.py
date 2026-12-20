"""Staff accounts in Django Administration (Super Admins only).

Django Administration and Admin › Staff in the store administration manage the
same accounts with the same rules (accounts.rules): the role and an Admin's
sections, nobody changing their own role or deactivating themselves, always
one active Super Admin, and every change in the audit history. Sign-in at
either door goes through the same five-attempt lock (accounts.backends).
"""

from django import forms
from django.contrib import admin
from django.contrib.admin.utils import unquote
from django.contrib.auth import get_user_model
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import BaseUserCreationForm, UserChangeForm
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q

from .models import StaffInvitation, StaffProfile
from .rules import (
    SECTION_LABELS,
    StaffRuleError,
    admin_sections,
    check_change,
    effective_sections,
    write_audit,
)

User = get_user_model()
Role = StaffProfile.Role
admin.site.unregister(User)
admin.site.unregister(Group)

SECTIONS_HELP = (
    "للمدير فقط: الأقسام التي تظهر له في لوحة الإدارة. "
    "المدير العام يرى كل الأقسام دائمًا. "
    "تغيير حالة الطلب وتسجيل استلام المبلغ يتطلبان قسم الطلبات."
)


def sign_in_taken(value, exclude_pk=None):
    """Staff sign in with their username or email: neither may match another
    account's username or email, in any letter case."""
    if not value:
        return False
    others = User.objects.filter(Q(username__iexact=value) | Q(email__iexact=value))
    if exclude_pk is not None:
        others = others.exclude(pk=exclude_pk)
    return others.exists()


def pending_invitation(email):
    return bool(email) and StaffInvitation.objects.filter(
        email__iexact=email, accepted_at__isnull=True, revoked_at__isnull=True
    ).exists()


class AccessFields(forms.Form):
    """Role and sections, on both the add and the change form."""

    role = forms.ChoiceField(label="الدور", choices=Role.choices)
    sections = forms.MultipleChoiceField(
        label="الأقسام المتاحة",
        choices=list(SECTION_LABELS.items()),
        widget=forms.CheckboxSelectMultiple,
        required=False,
        help_text=SECTIONS_HELP,
    )

    def clean_access(self, cleaned):
        role = cleaned.get("role")
        if role == Role.ADMIN:
            try:
                cleaned["sections"] = admin_sections(cleaned.get("sections"))
            except StaffRuleError as e:
                self.add_error("sections", e.message)
        else:
            cleaned["sections"] = None
        return cleaned


class StaffCreationForm(AccessFields, BaseUserCreationForm):
    """A new staff account in one step: email (also the username), name,
    password, role and sections."""

    class Meta(BaseUserCreationForm.Meta):
        model = User
        fields = ("email", "first_name", "last_name")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["email"].required = True
        self.fields["role"].initial = Role.ADMIN
        self.fields["sections"].initial = list(SECTION_LABELS)

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if sign_in_taken(email):
            raise ValidationError("لهذا البريد حساب موظف بالفعل.")
        if pending_invitation(email):
            raise ValidationError("توجد دعوة معلقة لهذا البريد. ألغها أولًا من قائمة الموظفين.")
        # Accounts made here sign in with their email, like invited ones.
        self.instance.username = email
        return email

    def clean(self):
        return self.clean_access(super().clean())


class StaffChangeForm(AccessFields, UserChangeForm):
    actor = None  # the signed-in Super Admin, set by StaffAdmin.get_form

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        profile = getattr(self.instance, "staff", None)
        if profile is not None:
            self.fields["role"].initial = profile.role
            self.fields["sections"].initial = effective_sections(profile)

    def clean_username(self):
        username = self.cleaned_data["username"]
        if sign_in_taken(username, exclude_pk=self.instance.pk):
            raise ValidationError("هذا الاسم مستخدم لحساب آخر (اسم مستخدم أو بريد).")
        return username

    def clean_email(self):
        email = (self.cleaned_data.get("email") or "").strip().lower()
        if sign_in_taken(email, exclude_pk=self.instance.pk):
            raise ValidationError("هذا البريد مستخدم لحساب آخر.")
        if email and email != (self.instance.email or "").lower() and pending_invitation(email):
            raise ValidationError("توجد دعوة معلقة لهذا البريد.")
        return email

    def clean(self):
        cleaned = self.clean_access(super().clean())
        # self.instance still holds the saved values here.
        try:
            check_change(
                self.actor, self.instance,
                role=cleaned.get("role"), active=cleaned.get("is_active"),
            )
        except StaffRuleError as e:
            raise ValidationError(e.message)
        return cleaned


@admin.register(User)
class StaffAdmin(UserAdmin):
    """Staff accounts. The store role (and an Admin's sections) decides every
    permission; Django's own groups and per-model permissions are not used."""

    form = StaffChangeForm
    add_form = StaffCreationForm
    list_display = ("username", "get_full_name", "email", "role", "access", "is_active", "last_login")
    list_filter = ("is_active", "staff__role")
    search_fields = ("username", "email", "first_name", "last_name")
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("البيانات", {"fields": ("first_name", "last_name", "email")}),
        ("الدور والأقسام", {"fields": ("role", "sections")}),
        ("الحالة", {"fields": ("is_active", "lock_state", "last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "first_name", "last_name", "password1", "password2")}),
        ("الدور والأقسام", {"classes": ("wide",), "fields": ("role", "sections")}),
    )
    readonly_fields = ("last_login", "date_joined", "lock_state")
    actions = ["unlock"]

    @admin.display(description="الدور", ordering="staff__role")
    def role(self, obj):
        return obj.staff.get_role_display() if hasattr(obj, "staff") else "—"

    @admin.display(description="الأقسام")
    def access(self, obj):
        profile = getattr(obj, "staff", None)
        if profile is None:
            return "—"
        if profile.role == Role.SUPER_ADMIN:
            return "كل الأقسام"
        sections = effective_sections(profile)
        if len(sections) == len(SECTION_LABELS):
            return "كل الأقسام"
        return "، ".join(SECTION_LABELS[s] for s in sections)

    @admin.display(description="قفل الدخول")
    def lock_state(self, obj):
        from django.utils import timezone

        profile = getattr(obj, "staff", None)
        if profile and profile.locked_until and profile.locked_until > timezone.now():
            return f"مقفول حتى {timezone.localtime(profile.locked_until):%Y-%m-%d %H:%M} (استخدم إجراء «فك قفل الدخول» من القائمة)"
        return "غير مقفول"

    def get_form(self, request, obj=None, **kwargs):
        Form = super().get_form(request, obj, **kwargs)
        return type(Form.__name__, (Form,), {"actor": request.user})

    def audit(self, request, action, user, **details):
        actor = request.user
        write_audit(
            role=getattr(getattr(actor, "staff", None), "role", ""),
            actor=f"staff:{actor.get_username()}",
            action=action, entity_id=user.pk,
            username=user.get_username(), via="django-admin", **details,
        )

    def save_model(self, request, obj, form, change):
        role = form.cleaned_data["role"]
        sections = form.cleaned_data["sections"]
        with transaction.atomic():
            old = User.objects.select_related("staff").filter(pk=obj.pk).first() if change else None
            old_profile = getattr(old, "staff", None) if old else None
            if change:
                # Checked again inside the transaction (another Super Admin may
                # have changed things since the form was opened).
                check_change(request.user, old, role=role, active=obj.is_active)
            super().save_model(request, obj, form, change)
            profile = StaffProfile.objects.filter(user=obj).first() or StaffProfile(user=obj)
            profile.role, profile.sections = role, sections
            profile.save()
            if not change:
                self.audit(request, "created", obj, staffRole=role, sections=effective_sections(profile))
                return
            before = (old_profile.role if old_profile else None, effective_sections(old_profile))
            after = (role, effective_sections(profile))
            if before != after:
                self.audit(request, "role" if before[0] != role else "sections", obj,
                           before=before[0], after=role, sectionsBefore=before[1], sectionsAfter=after[1])
            if old.is_active != obj.is_active:
                self.audit(request, "activate" if obj.is_active else "deactivate", obj)

    def user_change_password(self, request, id, form_url=""):
        user = self.get_object(request, unquote(id))
        before = user.password if user else None
        response = super().user_change_password(request, id, form_url)
        if user is not None and request.method == "POST":
            user.refresh_from_db()
            if user.password != before:
                # Like a reset from Admin › Staff: the lock is cleared, and the
                # new password ends that person's open sessions everywhere.
                StaffProfile.objects.filter(user=user).update(failed_logins=0, locked_until=None)
                self.audit(request, "password_changed" if user.pk == request.user.pk else "password_reset", user)
        return response

    @admin.action(description="فك قفل الدخول")
    def unlock(self, request, queryset):
        for user in queryset.select_related("staff"):
            profile = getattr(user, "staff", None)
            if profile and (profile.failed_logins or profile.locked_until):
                profile.failed_logins = 0
                profile.locked_until = None
                profile.save(update_fields=["failed_logins", "locked_until"])
                self.audit(request, "unlock", user)

    def get_actions(self, request):
        actions = super().get_actions(request)
        # Deleting is done from Admin › Staff only, one account at a time,
        # with its checks (accounts.rules.check_delete).
        actions.pop("delete_selected", None)
        return actions

    def has_delete_permission(self, request, obj=None):
        # See get_actions: Admin › Staff is the one place to delete.
        return False


@admin.register(StaffInvitation)
class StaffInvitationAdmin(admin.ModelAdmin):
    """Invitations are sent and cancelled from the store administration
    (Staff); here they can only be viewed."""

    list_display = ("email", "role", "invited_by", "created_at", "accepted_at", "revoked_at")
    list_filter = ("role",)
    search_fields = ("email",)
    exclude = ("nonce",)
    readonly_fields = ("email", "role", "sections", "invited_by", "invited_by_actor", "created_at",
                       "accepted_at", "accepted_user", "revoked_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
