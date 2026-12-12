"""Imports the current local JSON data into the database.

Reads (never writes) the data directory used by the Next.js preview:
  imported.json    – Shopify catalog snapshot
  editorial.json   – staff edits (overrides) and the product audit history
  collections.json – manual collection orders and their audit history

Idempotent: products are upserted by their stable IDs and audit entries are
de-duplicated by fingerprint, so it can be re-run safely.

After the storefront switched to the backend, the database is the source of
truth and editorial.json / collections.json stop changing. By default a
re-run therefore never overwrites a product that is already marked edited in
the database, nor an existing collection order; only the Shopify snapshot of
unedited products is refreshed. `--sync-overrides` applies the files'
staff edits and orders anyway (used once, at the switch-over).
"""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.dateparse import parse_datetime

from catalog.models import CollectionOrder, Product
from catalog.records import record_audit, save_record


def read(path: Path, fallback):
    if not path.exists():
        return fallback
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


class Command(BaseCommand):
    help = "Import imported.json, editorial.json and collections.json (read-only)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--data-dir",
            default=str(settings.REPO_DIR / "database" / "local"),
            help="Directory containing the JSON files (default: database/local).",
        )
        parser.add_argument(
            "--sync-overrides",
            action="store_true",
            help="Apply editorial overrides and collection orders even over database edits.",
        )

    @transaction.atomic
    def handle(self, *args, data_dir, sync_overrides=False, **options):
        root = Path(data_dir)
        if not root.is_dir():
            raise CommandError(f"Data directory not found: {root}")
        imported = read(root / "imported.json", {"products": []})["products"]
        editorial = read(root / "editorial.json", {"overrides": {}, "audit": []})
        collections = read(root / "collections.json", {"orders": {}, "audit": []})
        overrides = editorial.get("overrides", {})

        edited_in_db = set(
            Product.objects.filter(edited=True).values_list("id", flat=True)
        )
        created = updated = skipped = 0
        for record in imported:
            if record["id"] in overrides:
                continue
            if record["id"] in edited_in_db:
                skipped += 1
                continue
            exists = Product.objects.filter(pk=record["id"]).exists()
            save_record(record, edited=False, keep_source=False)
            created, updated = (created, updated + 1) if exists else (created + 1, updated)
        for record in overrides.values():
            if record["id"] in edited_in_db and not sync_overrides:
                skipped += 1
                continue
            # Keep the Shopify provenance from the snapshot when the override
            # does not carry it.
            if "source" not in record:
                original = next((p for p in imported if p["id"] == record["id"]), None)
                if original and "source" in original:
                    record = {**record, "source": original["source"]}
            exists = Product.objects.filter(pk=record["id"]).exists()
            save_record(record, edited=True, keep_source=False)
            created, updated = (created, updated + 1) if exists else (created + 1, updated)

        audit_new = sum(
            record_audit("product", e.get("productId", ""), e)
            for e in editorial.get("audit", [])
        )
        for key, order in collections.get("orders", {}).items():
            if not sync_overrides and CollectionOrder.objects.filter(key=key).exists():
                continue
            CollectionOrder.objects.update_or_create(
                key=key,
                defaults={
                    "product_ids": order["ids"],
                    "updated_at": parse_datetime(order["updatedAt"]),
                    "updated_by": order["updatedBy"],
                },
            )
        audit_new += sum(
            record_audit("collection", e.get("collection", ""), e)
            for e in collections.get("audit", [])
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"Products: {created} created, {updated} updated, "
                f"{skipped} kept (edited in backend). "
                f"Collection orders: {len(collections.get('orders', {}))}. "
                f"New audit entries: {audit_new}."
            )
        )
