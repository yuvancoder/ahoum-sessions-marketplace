import hashlib
import hmac
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

import requests
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.tests.test_auth import auth_client
from apps.bookings import razorpay_service
from apps.bookings.models import Booking
from apps.marketplace.models import Session

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

RAZORPAY_ON = override_settings(
    STORAGES=STORAGES,
    RAZORPAY_KEY_ID="rzp_test_dummy",
    RAZORPAY_KEY_SECRET="rzp_secret_dummy",
    PAYMENT_PROVIDER="razorpay",
)
NO_PAYMENTS = override_settings(STORAGES=STORAGES, RAZORPAY_KEY_ID="", RAZORPAY_KEY_SECRET="", STRIPE_SECRET_KEY="", PAYMENT_PROVIDER="auto")


class FakeResponse:
    def __init__(self, payload):
        self._payload = payload

    def raise_for_status(self):
        pass

    def json(self):
        return self._payload


def sign(order_id: str, payment_id: str, secret: str = "rzp_secret_dummy") -> str:
    return hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


@RAZORPAY_ON
class RazorpayFlowTests(TestCase):
    def setUp(self):
        self.creator = User.objects.create_user("c@example.com", role=User.Role.CREATOR)
        self.user = User.objects.create_user("u@example.com")
        self.session = Session.objects.create(
            creator=self.creator, title="Paid Sound Bath", description="x", category="sound_healing",
            price=Decimal("799"), duration_minutes=60, capacity=10,
            starts_at=timezone.now() + timedelta(days=2),
        )

    def _book(self, order_id="order_test_1"):
        order = {"id": order_id, "amount": 79900, "currency": "INR", "status": "created"}
        with patch("apps.bookings.razorpay_service.requests.post", return_value=FakeResponse(order)) as m:
            res = auth_client(self.user).post(reverse("booking-list"), {"session": str(self.session.id)}, format="json")
        return res, m

    def test_config_reports_razorpay(self):
        res = self.client.get(reverse("config"))
        self.assertEqual(res.data["payment_provider"], "razorpay")
        self.assertNotIn("razorpay_key_secret", res.data)

    def test_paid_booking_creates_razorpay_order(self):
        res, mock = self._book()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data["requires_payment"])
        payment = res.data["payment"]
        self.assertEqual(payment["provider"], "razorpay")
        self.assertEqual(payment["key_id"], "rzp_test_dummy")
        self.assertEqual(payment["order_id"], "order_test_1")
        self.assertEqual(payment["amount"], 79900)
        self.assertNotIn("razorpay_key_secret", res.data)
        sent = mock.call_args.kwargs["json"]
        self.assertEqual(sent["amount"], 79900)
        self.assertEqual(sent["currency"], "INR")
        booking = Booking.objects.get()
        self.assertEqual(booking.status, "pending")
        self.assertEqual(booking.razorpay_order_id, "order_test_1")
        self.assertEqual(booking.payment_provider, "razorpay")

    def test_valid_signature_confirms_booking(self):
        booking_id = self._book()[0].data["booking"]["id"]
        res = auth_client(self.user).post(
            reverse("booking-verify-payment", args=[booking_id]),
            {"razorpay_order_id": "order_test_1", "razorpay_payment_id": "pay_1",
             "razorpay_signature": sign("order_test_1", "pay_1")},
            format="json",
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["status"], "confirmed")
        booking = Booking.objects.get(pk=booking_id)
        self.assertEqual(booking.razorpay_payment_id, "pay_1")
        self.assertEqual(booking.amount_paid, Decimal("799"))

    def test_tampered_signature_rejected(self):
        booking_id = self._book()[0].data["booking"]["id"]
        res = auth_client(self.user).post(
            reverse("booking-verify-payment", args=[booking_id]),
            {"razorpay_order_id": "order_test_1", "razorpay_payment_id": "pay_1",
             "razorpay_signature": sign("order_test_1", "pay_1", secret="attacker")},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["code"], "payment_invalid")
        self.assertEqual(Booking.objects.get(pk=booking_id).status, "pending")

    def test_foreign_order_rejected(self):
        booking_id = self._book()[0].data["booking"]["id"]
        res = auth_client(self.user).post(
            reverse("booking-verify-payment", args=[booking_id]),
            {"razorpay_order_id": "order_other", "razorpay_payment_id": "pay_1",
             "razorpay_signature": sign("order_other", "pay_1")},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["code"], "payment_mismatch")

    def test_razorpay_api_failure_cancels_booking(self):
        with patch("apps.bookings.razorpay_service.requests.post", side_effect=requests.Timeout()):
            res = auth_client(self.user).post(reverse("booking-list"), {"session": str(self.session.id)}, format="json")
        self.assertEqual(res.status_code, 502)
        self.assertEqual(Booking.objects.get().status, "cancelled")

    def test_signature_verifier(self):
        self.assertTrue(razorpay_service.verify_signature("o1", "p1", sign("o1", "p1")))
        self.assertFalse(razorpay_service.verify_signature("o1", "p1", ""))
        self.assertFalse(razorpay_service.verify_signature("o1", "p2", sign("o1", "p1")))


@NO_PAYMENTS
class NoPaymentProviderTests(TestCase):
    def test_paid_booking_without_provider_is_rejected(self):
        creator = User.objects.create_user("c@example.com", role=User.Role.CREATOR)
        user = User.objects.create_user("u@example.com")
        session = Session.objects.create(
            creator=creator, title="Paid", description="x", category="sound_healing",
            price=Decimal("100"), duration_minutes=30, capacity=5,
            starts_at=timezone.now() + timedelta(days=1),
        )
        res = auth_client(user).post(reverse("booking-list"), {"session": str(session.id)}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["code"], "payments_unavailable")
        self.assertFalse(Booking.objects.exists())
