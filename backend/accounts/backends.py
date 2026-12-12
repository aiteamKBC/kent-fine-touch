"""Django Administration sign-in with the store's rules.

Django Administration and the store administration share the same staff
accounts, so they share one sign-in check (accounts.api.attempt_login): the
same five-attempt lock, counted across both, and a locked account cannot sign
in at either door. Only Super Admins pass Django's own is_staff check.
"""

from django.contrib.auth.backends import ModelBackend


class StaffBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        from .api import attempt_login

        if username is None:
            username = kwargs.get("email")
        user, _ = attempt_login(username, password)
        return user if user is not None and self.user_can_authenticate(user) else None
