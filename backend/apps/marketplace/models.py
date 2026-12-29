import uuid
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.validators import FileExtensionValidator, MinValueValidator
from django.db import models
from django.utils import timezone


def cover_upload_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "png"
    return f"sessions/{instance.id}/{uuid.uuid4().hex}.{ext}"


class Category(models.TextChoices):
    MEDITATION = "meditation", "Meditation"
    BREATHWORK = "breathwork", "Breathwork"
    SOUND_HEALING = "sound_healing", "Sound Healing"
    YOGA = "yoga", "Yoga & Movement"
    ASTROLOGY = "astrology", "Astrology"
    ENERGY_HEALING = "energy_healing", "Energy Healing"
    TAROT = "tarot", "Tarot & Oracle"
    RETREAT = "retreat", "Retreat"
    WORKSHOP = "workshop", "Workshop"


class Session(models.Model):
    """A bookable spiritual-wellbeing session offered by a Creator."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sessions"
    )
    title = models.CharField(max_length=140)
    description = models.TextField()
    category = models.CharField(max_length=20, choices=Category.choices)
    price = models.DecimalField(
        max_digits=8, decimal_places=2, default=Decimal("0"), validators=[MinValueValidator(Decimal("0"))]
    )
    duration_minutes = models.PositiveIntegerField(default=60, validators=[MinValueValidator(5)])
    capacity = models.PositiveIntegerField(default=20, validators=[MinValueValidator(1)])
    starts_at = models.DateTimeField()
    is_online = models.BooleanField(default=True)
    location = models.CharField(max_length=200, blank=True, help_text="Venue address or online meeting link")
    cover_image = models.ImageField(
        upload_to=cover_upload_path,
        blank=True,
        null=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"])],
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PUBLISHED)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at"]
        indexes = [models.Index(fields=["status", "starts_at"]), models.Index(fields=["category"])]

    def __str__(self):
        return f"{self.title} @ {self.starts_at:%Y-%m-%d %H:%M}"

    @property
    def ends_at(self):
        return self.starts_at + timedelta(minutes=self.duration_minutes)

    @property
    def is_past(self):
        return self.ends_at < timezone.now()

    @property
    def seats_taken(self):
        return self.bookings.filter(status="confirmed").count()

    @property
    def seats_remaining(self):
        return max(self.capacity - self.seats_taken, 0)

    @property
    def is_sold_out(self):
        return self.seats_remaining <= 0

    @property
    def cover_url(self):
        if not self.cover_image:
            return ""
        try:
            return self.cover_image.url
        except Exception:
            return ""

    def get_category_display(self):
        return Category(self.category).label
