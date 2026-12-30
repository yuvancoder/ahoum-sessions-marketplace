from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.tests.test_auth import auth_client
from apps.bookings.models import Booking
from apps.marketplace.models import Session

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}


@override_settings(STORAGES=STORAGES, STRIPE_SECRET_KEY="sk_test_dummy", STRIPE_WEBHOOK_SECRET="whsec_dummy", PAYMENT_PROVIDER="stripe")
class StripeFlowTests(TestCase):
    def setUp(self):
        self.creator = User.objects.create_user("c@example.com", role=User.Role.CREATOR)
        self.user = User.objects.create_user("u@example.com")
        self.session = Session.objects.create(
            creator=self.creator, title="Paid Sound Bath", description="x", category="sound_healing",
            price=Decimal("799"), duration_minutes=60, capacity=10,
            starts_at=timezone.now() + timedelta(days=2),
        )

    def _book(self):
        def fake_create(booking):
            booking.stripe_checkout_session_id = "cs_test_1"
            booking.save(update_fields=["stripe_checkout_session_id"])
            return "https://checkout.stripe.test/cs_1"

        with patch("apps.bookings.stripe_service.create_checkout_session", side_effect=fake_create) as m:
            res = auth_client(self.user).post(reverse("booking-list"), {"session": str(self.session.id)}, format="json")
        return res, m

    def test_paid_booking_returns_checkout_url_and_pending_booking(self):
        res, mock = self._book()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data["requires_payment"])
        self.assertEqual(res.data["checkout_url"], "https://checkout.stripe.test/cs_1")
        self.assertEqual(Booking.objects.get().status, "pending")
        mock.assert_called_once()

    def test_confirm_payment_action_after_stripe_reports_paid(self):
        res, _ = self._book()
        booking_id = res.data["booking"]["id"]
        with patch("apps.bookings.stripe_service.retrieve_checkout_session", return_value={"payment_status": "paid"}):
            res = auth_client(self.user).post(reverse("booking-confirm-payment", args=[booking_id]))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], "confirmed")
        self.assertEqual(Booking.objects.get().amount_paid, Decimal("799"))

    def test_confirm_payment_not_paid_yet(self):
        res, _ = self._book()
        booking_id = res.data["booking"]["id"]
        with patch("apps.bookings.stripe_service.retrieve_checkout_session", return_value={"payment_status": "unpaid"}):
            res = auth_client(self.user).post(reverse("booking-confirm-payment", args=[booking_id]))
        self.assertEqual(res.data["status"], "pending")

    def _webhook(self, event_type, booking_id):
        event = {"type": event_type, "data": {"object": {"metadata": {"booking_id": booking_id}, "payment_status": "paid"}}}
        with patch("apps.bookings.stripe_service.verify_webhook", return_value=event):
            return APIClient().post(reverse("stripe-webhook"), data="{}", content_type="application/json",
                                    HTTP_STRIPE_SIGNATURE="t=1,v1=x")

    def test_webhook_completed_confirms_booking(self):
        res, _ = self._book()
        booking_id = res.data["booking"]["id"]
        self.assertEqual(self._webhook("checkout.session.completed", booking_id).status_code, 200)
        self.assertEqual(Booking.objects.get(pk=booking_id).status, "confirmed")

    def test_webhook_expired_cancels_booking(self):
        res, _ = self._book()
        booking_id = res.data["booking"]["id"]
        self._webhook("checkout.session.expired", booking_id)
        self.assertEqual(Booking.objects.get(pk=booking_id).status, "cancelled")

    def test_invalid_signature_rejected(self):
        import stripe
        with patch("stripe.Webhook.construct_event", side_effect=stripe.SignatureVerificationError("bad", "sig")):
            res = APIClient().post(reverse("stripe-webhook"), data="{}", content_type="application/json",
                                   HTTP_STRIPE_SIGNATURE="bad")
        self.assertEqual(res.status_code, 400)
