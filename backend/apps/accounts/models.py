import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.core.validators import FileExtensionValidator
from django.db import models
from django.utils import timezone

from .managers import UserManager


def avatar_upload_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "png"
    return f"avatars/{instance.id}/{uuid.uuid4().hex}.{ext}"


class User(AbstractBaseUser, PermissionsMixin):
    """Custom user. Email is the unique identifier (OAuth-first design)."""

    class Role(models.TextChoices):
        USER = "user", "User"
        CREATOR = "creator", "Creator"

    class Provider(models.TextChoices):
        GOOGLE = "google", "Google"
        GITHUB = "github", "GitHub"
        PASSWORD = "password", "Password"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    name = models.CharField(max_length=120, blank=True)
    bio = models.CharField(max_length=500, blank=True)
    avatar = models.ImageField(
        upload_to=avatar_upload_path,
        blank=True,
        null=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp", "gif"])],
    )
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.USER)
    oauth_provider = models.CharField(max_length=10, choices=Provider.choices, default=Provider.PASSWORD)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    last_login = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self):
        return self.display_name

    @property
    def display_name(self):
        return self.name or self.email.split("@")[0]

    @property
    def is_creator(self):
        return self.role == self.Role.CREATOR

    @property
    def avatar_url(self):
        if not self.avatar:
            return ""
        try:
            return self.avatar.url
        except Exception:
            return ""
