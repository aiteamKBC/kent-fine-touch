from django.core.management.base import BaseCommand

from commerce.paymob import expire_checkouts


class Command(BaseCommand):
    help = "Release stock reserved for expired Paymob checkouts after the callback grace period."

    def handle(self, **options):
        count = expire_checkouts()
        self.stdout.write(f"Expired Paymob checkouts: {count}")
