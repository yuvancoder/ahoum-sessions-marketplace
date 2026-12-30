import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Awaiting payment"
        CONFIRMED = "confirmed", "Confirmed"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="bookings")
    session = models.ForeignKey("marketplace.Session", on_delete=models.CASCADE, related_name="bookings")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CONFIRMED)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0"))
    stripe_checkout_session_id = models.CharField(max_length=255, blank=True, default="", db_index=True)
    razorpay_order_id = models.CharField(max_length=255, blank=True, default="", db_index=True)
    razorpay_payment_id = models.CharField(max_length=255, blank=True, default="")
    payment_provider = models.CharField(max_length=20, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "status"])]

    def __str__(self):
        return f"{self.user_id} -> {self.session.title} ({self.status})"

    @property
    def is_active(self):
        """Active = confirmed and the session has not finished yet."""
        return self.status == self.Status.CONFIRMED and not self.session.is_past

    @property
    def is_past(self):
        return self.session.is_past

    def cancel(self):
        self.status = self.Status.CANCELLED
        self.cancelled_at = timezone.now()
        self.save(update_fields=["status", "cancelled_at", "updated_at"])

    def confirm(self):
        self.status = self.Status.CONFIRMED
        self.amount_paid = self.session.price
        self.save(update_fields=["status", "amount_paid", "razorpay_payment_id", "updated_at"])
