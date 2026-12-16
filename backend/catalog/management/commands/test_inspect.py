"""For the isolated browser tests only (tests/support/backend.ts): read what
the database stored, as JSON, and reset the collection orders.

  manage.py test_inspect audit [--entity product] [--id prd_x]
  manage.py test_inspect product <id>
  manage.py test_inspect collections
  manage.py test_inspect reset-collections

Refuses to run anywhere but an isolated test database (KENT_DATA_DIR and
SQLite), so it can never touch the developer's or the live data.
"""

import json
import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from catalog.api import products_queryset
from catalog.models import AuditEntry, CollectionOrder
from catalog.records import to_record


def stamp(value):
    return value.isoformat().replace("+00:00", "Z")


class Command(BaseCommand):
    help = "Isolated browser tests only: print stored data as JSON."

    def add_arguments(self, parser):
        parser.add_argument("what", choices=["audit", "product", "collections", "reset-collections"])
        parser.add_argument("id", nargs="?")
        parser.add_argument("--entity")
        parser.add_argument("--id", dest="entity_id")

    def handle(self, *args, what, id=None, entity=None, entity_id=None, **options):
        if not os.environ.get("KENT_DATA_DIR") or settings.DATABASES["default"]["ENGINE"] != "django.db.backends.sqlite3":
            raise CommandError("test_inspect runs only against the isolated test database.")
        if what == "audit":
            entries = AuditEntry.objects.all()
            if entity:
                entries = entries.filter(entity=entity)
            if entity_id:
                entries = entries.filter(entity_id=entity_id)
            value = {"entries": [e.payload for e in entries.order_by("timestamp", "id")]}
        elif what == "product":
            product = products_queryset().filter(pk=id).first()
            if product is None:
                raise CommandError(f"No product {id}")
            value = {"product": to_record(product)}
        elif what == "collections":
            value = {"orders": {
                c.key: {"ids": c.product_ids, "updatedAt": stamp(c.updated_at), "updatedBy": c.updated_by}
                for c in CollectionOrder.objects.all()
            }}
        else:
            CollectionOrder.objects.all().delete()
            value = {"ok": True}
        self.stdout.write(json.dumps(value))
