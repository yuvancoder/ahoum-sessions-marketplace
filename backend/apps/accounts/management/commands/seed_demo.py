"""
Seed the marketplace with demo creators, sessions and bookings.

Idempotent: running it again only adds what is missing.
Cover images are read from backend/seed_assets/<category>.jpg and uploaded to MinIO/S3.
"""
import logging
from datetime import datetime, time as dtime, timedelta
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.bookings.models import Booking
from apps.marketplace.models import Session

logger = logging.getLogger("apps.accounts.seed")
SEED_ASSETS = Path(settings.BASE_DIR) / "seed_assets"


def _local(days: int, hour: int, minute: int):
    """Return an aware datetime `days` from today at hour:minute in the project time zone."""
    today = timezone.localdate()
    naive = datetime.combine(today + timedelta(days=days), dtime(hour=hour, minute=minute))
    return timezone.make_aware(naive, timezone.get_current_timezone())


DEMO_CREATORS = [
    {"email": "maya@ahoum.dev", "name": "Maya Ishani", "bio": "Sound healer and meditation guide. 10 years of practice in the Himalayas."},
    {"email": "arjun@ahoum.dev", "name": "Arjun Ved", "bio": "Breathwork coach and pranayama teacher."},
    {"email": "luna@ahoum.dev", "name": "Luna Saraswati", "bio": "Vedic astrologer and tarot reader."},
]
DEMO_USERS = [
    {"email": "demo@ahoum.dev", "name": "Demo User"},
    {"email": "tara@ahoum.dev", "name": "Tara Nair"},
    {"email": "kabir@ahoum.dev", "name": "Kabir Shah"},
]

D = Decimal
SESSIONS = [
    ("maya@ahoum.dev", "Full Moon Sound Bath", "sound_healing", D("799"), 90, 25, 3, True,
     "A deeply restorative gong and singing-bowl journey under the full moon. Bring a blanket and an open heart."),
    ("maya@ahoum.dev", "Crystal Bowl Meditation", "meditation", D("0"), 45, 30, 5, True,
     "A free guided meditation with crystal singing bowls to reset your nervous system."),
    ("maya@ahoum.dev", "Himalayan Silence Retreat", "retreat", D("8500"), 480, 12, 21, False,
     "A one-day silent retreat with breath, journaling and mindful meals.", "Rishikesh, Uttarakhand"),
    ("arjun@ahoum.dev", "Sunrise Breathwork", "breathwork", D("499"), 60, 40, 2, True,
     "Conscious connected breathing to release stored tension and energise your morning."),
    ("arjun@ahoum.dev", "Pranayama for Anxiety", "breathwork", D("599"), 50, 20, 8, True,
     "Simple, science-backed breathing techniques you can use anywhere."),
    ("arjun@ahoum.dev", "Morning Hatha Yoga", "yoga", D("350"), 75, 15, 4, False,
     "Grounding Hatha practice for all levels in an open-air studio.", "Indiranagar, Bengaluru"),
    ("luna@ahoum.dev", "Vedic Astrology Basics", "astrology", D("1200"), 120, 30, 6, True,
     "Learn how to read your birth chart: planets, houses and the dasha system."),
    ("luna@ahoum.dev", "Tarot Circle: New Beginnings", "tarot", D("650"), 90, 16, 10, True,
     "A guided three-card spread and group reading to welcome the new season."),
    ("luna@ahoum.dev", "Chakra Energy Healing", "energy_healing", D("1500"), 60, 8, 14, True,
     "A personalised reiki and chakra balancing session in a small group."),
    ("maya@ahoum.dev", "Evening Wind-Down Meditation", "meditation", D("199"), 30, 50, -3, True,
     "A past session kept for demoing past bookings."),
]


class Command(BaseCommand):
    help = "Seed demo data (creators, users, sessions, bookings)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="Create sessions even if they already exist.")

    @transaction.atomic
    def handle(self, *args, **options):
        creators: dict[str, User] = {}
        for data in DEMO_CREATORS:
            user, _ = User.objects.get_or_create(
                email=data["email"],
                defaults={"name": data["name"], "bio": data["bio"], "role": User.Role.CREATOR,
                          "oauth_provider": User.Provider.PASSWORD},
            )
            if user.role != User.Role.CREATOR:
                user.role = User.Role.CREATOR
                user.save(update_fields=["role"])
            creators[data["email"]] = user

        users = []
        for data in DEMO_USERS:
            user, _ = User.objects.get_or_create(email=data["email"], defaults={"name": data["name"]})
            users.append(user)

        created_sessions = []
        for i, (creator_email, title, category, price, duration, capacity, days, online, desc, *rest) in enumerate(SESSIONS):
            if not options["force"] and Session.objects.filter(title=title).exists():
                created_sessions.append(Session.objects.get(title=title))
                continue
            # Pleasant, varied start times in the project time zone (e.g. 07:00, 18:30)
            hour = [7, 18, 9, 6, 19, 8, 11, 17, 16, 20][i % 10]
            minute = [0, 30, 15, 45][i % 4]
            session = Session.objects.create(
                creator=creators[creator_email],
                title=title,
                description=desc,
                category=category,
                price=price,
                duration_minutes=duration,
                capacity=capacity,
                starts_at=_local(days, hour, minute),
                is_online=online,
                location=rest[0] if rest else ("Google Meet link shared after booking" if online else ""),
                status=Session.Status.PUBLISHED,
            )
            self._attach_cover(session, category)
            created_sessions.append(session)

        # A few bookings so dashboards are not empty
        bookable = [s for s in created_sessions if s.price == 0][:1] + [s for s in created_sessions if s.price > 0][:4]
        for user in users:
            for session in bookable:
                if session.creator_id == user.id:
                    continue
                Booking.objects.get_or_create(
                    user=user,
                    session=session,
                    defaults={"status": Booking.Status.CONFIRMED, "amount_paid": session.price},
                )
        past = Session.objects.filter(title="Evening Wind-Down Meditation").first()
        if past:
            Booking.objects.get_or_create(
                user=users[0], session=past,
                defaults={"status": Booking.Status.CONFIRMED, "amount_paid": past.price},
            )

        self.stdout.write(self.style.SUCCESS(
            f"Seed complete: {len(creators)} creators, {len(users)} users, {Session.objects.count()} sessions, "
            f"{Booking.objects.count()} bookings."
        ))

    def _attach_cover(self, session: Session, category: str):
        path = SEED_ASSETS / f"{category}.jpg"
        if not path.exists():
            return
        try:
            with open(path, "rb") as fh:
                session.cover_image.save(f"{category}-{session.id.hex[:8]}.jpg", File(fh), save=True)
        except Exception as exc:  # storage may be unreachable; seeding must not fail
            logger.warning("Could not upload cover for %s: %s", session.title, exc)
