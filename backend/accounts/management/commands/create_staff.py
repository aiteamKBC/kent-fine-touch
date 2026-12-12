"""Creates (or updates) a staff account.

    manage.py create_staff --username ahmed --email ahmed@example.com --role SUPER_ADMIN

The password is asked for interactively (never on the command line or in
logs). `--password-env NAME` reads it from an environment variable instead,
for automated setups such as the isolated test backend.
"""

import getpass
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import StaffProfile


class Command(BaseCommand):
    help = "Create or update a staff account (SUPER_ADMIN or ADMIN)."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--email", default="")
        parser.add_argument("--first-name", default="")
        parser.add_argument("--role", required=True, choices=StaffProfile.Role.values)
        parser.add_argument("--password-env", help="Read the password from this environment variable.")

    @transaction.atomic
    def handle(self, *args, username, email, first_name, role, password_env=None, **options):
        if password_env:
            password = os.environ.get(password_env, "")
            if not password:
                raise CommandError(f"Environment variable {password_env} is empty")
        else:
            password = getpass.getpass("Password: ")
            if password != getpass.getpass("Password (again): "):
                raise CommandError("The passwords do not match")
        User = get_user_model()
        user = User.objects.filter(username=username).first() or User(username=username)
        user.email = email or user.email
        user.first_name = first_name or user.first_name
        try:
            validate_password(password, user=user)
        except ValidationError as e:
            raise CommandError(" ".join(e.messages))
        user.set_password(password)
        user.is_active = True
        user.save()
        profile, _ = StaffProfile.objects.get_or_create(user=user, defaults={"role": role})
        profile.role = role
        profile.failed_logins = 0
        profile.locked_until = None
        profile.save()
        self.stdout.write(self.style.SUCCESS(f"Staff account ready: {username} ({role})"))
