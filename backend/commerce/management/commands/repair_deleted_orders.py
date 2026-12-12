"""Repairs orders deleted while deleting only hid them (before 8 December
2026): an open order with a deletion event is cancelled by the store now,
which returns its stock once and takes it out of the sales figures. Safe to
run again: an order that is already cancelled is left as it is.

    python manage.py repair_deleted_orders           # report only
    python manage.py repair_deleted_orders --apply   # cancel them
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from catalog.models import Variant
from commerce.models import Order
from commerce.services import NOT_DELETABLE, ORDER_DELETED, cancel_deleted_order


class Command(BaseCommand):
    help = "Cancel open orders that the store deleted (report only without --apply)."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Cancel the affected orders.")

    def handle(self, *args, apply=False, **options):
        affected = Order.objects.filter(events__kind=ORDER_DELETED).distinct().order_by("number")
        if not affected:
            self.stdout.write("No deleted orders.")
        for listed in affected:
            with transaction.atomic():
                order = Order.objects.select_for_update().get(pk=listed.pk)
                deletion = order.events.filter(kind=ORDER_DELETED).order_by("created_at", "pk").first()
                items = list(order.items.values_list("variant_id", "quantity"))
                stock = lambda: {  # noqa: E731
                    v.id: v.inventory for v in Variant.objects.filter(pk__in=[i for i, _ in items if i])
                }
                if order.status == Order.Status.CANCELLED:
                    self.stdout.write(f"#{order.number}: already cancelled, nothing to do.")
                    continue
                if order.status in NOT_DELETABLE:
                    self.stdout.write(f"#{order.number}: {order.status}; left unchanged (shipped orders are not cancelled).")
                    continue
                if not apply:
                    self.stdout.write(f"#{order.number}: {order.status}; would be cancelled by the store. Stock now {stock()}.")
                    continue
                before = stock()
                cancel_deleted_order(
                    order, actor=deletion.actor, role=deletion.role,
                    note="Cancelled by the store (repair: the order had been deleted without cancelling)",
                )
                self.stdout.write(f"#{order.number}: cancelled. Stock {before} -> {stock()}.")
