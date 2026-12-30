from datetime import timedelta
from decimal import Decimal

from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.tests.test_auth import auth_client
from apps.bookings.models import Booking
from apps.marketplace.models import Session

NO_STRIPE = override_settings(STRIPE_SECRET_KEY="", PAYMENT_PROVIDER="stripe")

# Tests never touch MinIO: local file storage + plain static storage
TEST_STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}


@override_settings(STORAGES=TEST_STORAGES)
class Base(TestCase):
    def setUp(self):
        self.creator = User.objects.create_user("creator@example.com", role=User.Role.CREATOR)
        self.other_creator = User.objects.create_user("other@example.com", role=User.Role.CREATOR)
        self.user = User.objects.create_user("user@example.com")
        self.anon = APIClient()
        self.session = Session.objects.create(
            creator=self.creator, title="Sound Bath", description="Healing", category="sound_healing",
            price=Decimal("500"), duration_minutes=60, capacity=2,
            starts_at=timezone.now() + timedelta(days=3),
        )


@override_settings(STORAGES=TEST_STORAGES)
class SessionCrudTests(Base):
    def test_catalog_is_public(self):
        res = self.anon.get(reverse("session-list"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 1)

    def test_drafts_hidden_from_public(self):
        Session.objects.create(creator=self.creator, title="Draft", description="x", category="yoga",
                               starts_at=timezone.now() + timedelta(days=1), status=Session.Status.DRAFT)
        self.assertEqual(self.anon.get(reverse("session-list")).data["count"], 1)

    def test_user_cannot_create_session(self):
        payload = {"title": "X", "description": "y", "category": "yoga", "price": "0", "duration_minutes": 30,
                   "capacity": 5, "starts_at": (timezone.now() + timedelta(days=1)).isoformat()}
        res = auth_client(self.user).post(reverse("session-list"), payload, format="json")
        self.assertEqual(res.status_code, 403)

    def test_anonymous_cannot_create_session(self):
        res = self.anon.post(reverse("session-list"), {}, format="json")
        self.assertIn(res.status_code, (401, 403))

    def test_creator_can_create_session(self):
        payload = {"title": "New Yoga", "description": "y", "category": "yoga", "price": "100", "duration_minutes": 30,
                   "capacity": 5, "starts_at": (timezone.now() + timedelta(days=1)).isoformat()}
        res = auth_client(self.other_creator).post(reverse("session-list"), payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(Session.objects.get(id=res.data["id"]).creator, self.other_creator)

    def test_past_session_rejected(self):
        payload = {"title": "Old", "description": "y", "category": "yoga", "price": "0", "duration_minutes": 30,
                   "capacity": 5, "starts_at": (timezone.now() - timedelta(days=1)).isoformat()}
        res = auth_client(self.creator).post(reverse("session-list"), payload, format="json")
        self.assertEqual(res.status_code, 400)

    def test_non_owner_cannot_edit(self):
        url = reverse("session-detail", args=[self.session.id])
        res = auth_client(self.other_creator).patch(url, {"title": "Hacked"}, format="json")
        self.assertEqual(res.status_code, 403)
        self.session.refresh_from_db()
        self.assertEqual(self.session.title, "Sound Bath")

    def test_owner_can_edit_and_soft_delete(self):
        url = reverse("session-detail", args=[self.session.id])
        client = auth_client(self.creator)
        self.assertEqual(client.patch(url, {"title": "Renamed"}, format="json").status_code, 200)
        self.assertEqual(client.delete(url).status_code, 204)
        self.session.refresh_from_db()
        self.assertEqual(self.session.status, Session.Status.CANCELLED)

    def test_capacity_below_bookings_rejected(self):
        Booking.objects.create(user=self.user, session=self.session, status="confirmed")
        url = reverse("session-detail", args=[self.session.id])
        res = auth_client(self.creator).patch(url, {"capacity": 0}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_filters(self):
        self.assertEqual(self.anon.get(reverse("session-list"), {"category": "yoga"}).data["count"], 0)
        self.assertEqual(self.anon.get(reverse("session-list"), {"search": "sound"}).data["count"], 1)


@override_settings(STORAGES=TEST_STORAGES)
class BookingTests(Base):
    def book(self, user, session=None, client=None):
        return (client or auth_client(user)).post(
            reverse("booking-list"), {"session": str((session or self.session).id)}, format="json"
        )

    def test_requires_login(self):
        res = self.anon.post(reverse("booking-list"), {"session": str(self.session.id)}, format="json")
        self.assertEqual(res.status_code, 401)

    @NO_STRIPE
    def test_free_booking_confirmed(self):
        self.session.price = 0
        self.session.save()
        res = self.book(self.user)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertFalse(res.data["requires_payment"])
        self.assertEqual(Booking.objects.get().status, "confirmed")

    @NO_STRIPE
    def test_paid_without_stripe_is_rejected(self):
        res = self.book(self.user)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data["code"], "payments_unavailable")

    @NO_STRIPE
    def test_creator_cannot_book_own(self):
        res = self.book(self.creator)
        self.assertEqual(res.status_code, 400)

    @NO_STRIPE
    def test_double_booking_rejected(self):
        self.session.price = 0
        self.session.save()
        self.book(self.user)
        res = self.book(self.user)
        self.assertEqual(res.status_code, 400)

    @NO_STRIPE
    def test_sold_out(self):
        self.session.price = 0
        self.session.save()
        for i in range(2):
            u = User.objects.create_user(f"u{i}@example.com")
            self.assertEqual(self.book(u).status_code, 201)
        res = self.book(self.user)
        self.assertEqual(res.status_code, 400)
        self.assertIn("sold out", res.data["detail"].lower())

    @NO_STRIPE
    def test_cannot_book_past(self):
        past = Session.objects.create(creator=self.creator, title="Past", description="x", category="yoga",
                                      starts_at=timezone.now() - timedelta(days=2), duration_minutes=60)
        self.assertEqual(self.book(self.user, past).status_code, 400)

    @NO_STRIPE
    def test_active_and_past_scopes(self):
        self.session.price = 0
        self.session.save()
        past = Session.objects.create(creator=self.creator, title="Past", description="x", category="yoga",
                                      price=0, starts_at=timezone.now() - timedelta(days=2), duration_minutes=60)
        self.book(self.user)
        Booking.objects.create(user=self.user, session=past, status="confirmed")
        client = auth_client(self.user)
        active = client.get(reverse("booking-list"), {"scope": "active"}).data
        past_res = client.get(reverse("booking-list"), {"scope": "past"}).data
        self.assertEqual(active["count"], 1)
        self.assertEqual(active["results"][0]["session"]["title"], "Sound Bath")
        self.assertEqual(past_res["count"], 1)

    @NO_STRIPE
    def test_cancel_frees_seat(self):
        self.session.price = 0
        self.session.save()
        booking_id = self.book(self.user).data["booking"]["id"]
        res = auth_client(self.user).post(reverse("booking-cancel", args=[booking_id]))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.session.seats_taken, 0)
        # can book again after cancelling
        self.assertEqual(self.book(self.user).status_code, 201)

    @NO_STRIPE
    def test_cannot_see_others_booking(self):
        self.session.price = 0
        self.session.save()
        booking_id = self.book(self.user).data["booking"]["id"]
        self.assertEqual(auth_client(self.other_creator).get(reverse("booking-detail", args=[booking_id])).status_code, 404)


@override_settings(STORAGES=TEST_STORAGES)
class CreatorDashboardTests(Base):
    @NO_STRIPE
    def test_overview_forbidden_for_users(self):
        self.assertEqual(auth_client(self.user).get(reverse("creator-overview")).status_code, 403)

    @NO_STRIPE
    def test_overview_stats(self):
        self.session.price = 0
        self.session.save()
        Booking.objects.create(user=self.user, session=self.session, status="confirmed", amount_paid=Decimal("250"))
        res = auth_client(self.creator).get(reverse("creator-overview"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["stats"]["total_sessions"], 1)
        self.assertEqual(res.data["stats"]["total_bookings"], 1)
        self.assertEqual(Decimal(res.data["stats"]["revenue"]), Decimal("250"))
        self.assertEqual(len(res.data["recent_bookings"]), 1)

    def test_session_bookings_owner_only(self):
        url = reverse("session-bookings", args=[self.session.id])
        self.assertEqual(auth_client(self.other_creator).get(url).status_code, 403)
        self.assertEqual(auth_client(self.creator).get(url).status_code, 200)
